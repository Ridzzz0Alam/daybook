import { DrizzleQueryError } from "drizzle-orm";
import { type Db, getDb } from "@/lib/db/client";
import { lockEveryList } from "@/modules/lists/service/in-transaction";
import { findCounter, findMutation, insertMutation, lockPushes, saveLatestHlc } from "../db/queries";
import { laterHlc, limitHlc, parseHlc } from "../domain/hlc";
import { parseChange, pushSchema } from "../domain/protocol";
import { type Applied, refuse, type RefusalCode } from "../domain/store";
import { applyChange } from "./apply";

export type PushResult =
  | { id: string; status: "done" }
  | { id: string; status: "merged"; mergedInto: string }
  | { id: string; status: "rejected"; code: RefusalCode };

export type PushAnswer =
  | { ok: true; results: PushResult[]; serverTime: number }
  | { ok: false; error: "invalid" | "other_user" };

/**
 * Applies the waiting changes of a device in their order, each in a transaction of its own. One that arrives again gets the answer of the
 * first time. `other_user`: they were made by somebody else, who was signed in on that device before.
 */
export async function pushChanges(userId: string, input: unknown): Promise<PushAnswer> {
  const parsed = pushSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  if (parsed.data.userId !== userId) return { ok: false, error: "other_user" };
  const results: PushResult[] = [];
  for (const change of parsed.data.changes) {
    results.push(await withRetries(() => pushOne(userId, parsed.data.deviceId, change)));
  }
  return { ok: true, results, serverTime: Date.now() };
}

const codeOf = (error: unknown): string => {
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  return cause instanceof Error && "code" in cause ? String(cause.code) : "";
};

const DEADLOCK = "40P01";

/** A deadlock with something else that the user does at the same time ends one of the two, which can then run again. */
async function withRetries<Result>(run: () => Promise<Result>): Promise<Result> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      if (attempt === 3 || codeOf(error) !== DEADLOCK) throw error;
    }
  }
}

async function pushOne(userId: string, deviceId: string, input: { id: string }): Promise<PushResult> {
  const { id } = input;
  return getDb().transaction(async (tx) => {
    await lockPushes(tx, userId);
    const known = await findMutation(tx, userId, id);
    if (known) return toResult(id, known);

    const change = parseChange(input);
    const isOwnClock = change !== null && parseHlc(change.hlc)?.deviceId === deviceId;
    if (!change || !isOwnClock) return save(tx, userId, id, refuse("invalid"));

    await lockEveryList(tx, userId);
    const now = Date.now();
    const { latestHlc } = await findCounter(tx, userId);
    const hlc = limitHlc(change.hlc, latestHlc, now);
    const at = new Date(Math.min(parseHlc(hlc)?.millis ?? now, now));
    const applied = await orNothing(tx, (inner) => applyChange(inner, userId, change, { hlc, at }));
    const mergedFrom = "entityId" in change ? change.entityId : null;
    const result = await save(tx, userId, id, applied, mergedFrom);
    if (applied.ok) await saveLatestHlc(tx, userId, laterHlc(latestHlc, hlc) ?? hlc);
    return result;
  });
}

class Undone extends Error {
  constructor(readonly refused: Applied) {
    super("The change was refused");
  }
}

/** Runs `work`, and takes back what it wrote if it refuses. The transaction around it goes on. */
async function orNothing(tx: Db, work: (inner: Db) => Promise<Applied>): Promise<Applied> {
  try {
    return await tx.transaction(async (inner) => {
      const applied = await work(inner);
      if (!applied.ok) throw new Undone(applied);
      return applied;
    });
  } catch (error) {
    if (error instanceof Undone) return error.refused;
    // 22 and 23: the database does not take the values. Sending them again would never help, and would keep back all later changes.
    if (!/^2[23]/.test(codeOf(error))) throw error;
    console.error(`Sync: the database refused a change (${codeOf(error)})`);
    return refuse("invalid");
  }
}

type Answer = { status: "done" | "merged" | "rejected"; code: RefusalCode | null; mergedInto: string | null };

async function save(
  tx: Db,
  userId: string,
  id: string,
  applied: Applied,
  entityId: string | null = null,
): Promise<PushResult> {
  const mergedInto = applied.ok ? (applied.mergedInto ?? null) : null;
  const answer: Answer = applied.ok
    ? { status: mergedInto ? "merged" : "done", code: null, mergedInto }
    : { status: "rejected", code: applied.error ?? "not_found", mergedInto };
  await insertMutation(tx, userId, { ...answer, id, mergedFrom: mergedInto && entityId });
  return toResult(id, answer);
}

function toResult(id: string, { status, code, mergedInto }: Answer): PushResult {
  if (status === "rejected") return { id, status, code: code ?? "invalid" };
  return status === "merged" && mergedInto ? { id, status, mergedInto } : { id, status: "done" };
}
