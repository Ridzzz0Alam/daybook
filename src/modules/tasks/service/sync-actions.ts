import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import type { Db } from "@/lib/db/client";
import type { ServiceContext } from "@/lib/service-context";
import type { OutOfDate, ServiceResult } from "@/lib/service-result";
import { type Moment, refuse, type Refused } from "@/modules/sync/domain/store";
import { findRepeat } from "../db/repeat-queries";
import { findCompletedTimes, findSyncedTask, stampTasks, updateSyncedTask } from "../db/sync-queries";
import { changeLaterOccurrences, endBeforeOccurrence, moveOccurrence } from "./change-repeats";
import { completeOccurrence, skipOccurrence } from "./repeats";
import { removeDates, undoDates } from "./schedule";

const inputSchema = z.looseObject({
  id: z.uuidv7(),
  occurrenceDate: z.string().optional(),
  newTaskId: z.uuidv7().optional(),
});

type Service = (userId: string, input: unknown, context: ServiceContext) => Promise<ServiceResult | OutOfDate>;

const SERVICES = {
  completeOccurrence,
  skipOccurrence,
  moveOccurrence,
  changeLaterOccurrences,
  endBeforeOccurrence,
  removeDates,
  undo: undoDates,
} satisfies Record<string, Service>;

export type OccurrenceAction = keyof typeof SERVICES;

export const isOccurrenceAction = (action: string): action is OccurrenceAction => Object.hasOwn(SERVICES, action);

const occurrenceClock = (date: string) => `occurrence:${date}`;

/** What an action can change about a task, to find out what it did. */
async function stateOf(tx: Db, userId: string, id: string) {
  const row = await findSyncedTask(tx, userId, id);
  const repeat = await findRepeat(tx, userId, id);
  return { row, repeat, completed: await findCompletedTimes(tx, userId, id) };
}

/**
 * Runs what the user did with a repeating task or one occurrence of it, with the service that the screen uses, and gives the clock of the
 * change to everything it changed. `changeId` is the id of the change, which "undo" can name later. The caller holds the locks.
 */
export async function runOccurrenceAction(
  tx: Db,
  userId: string,
  { action, input, changeId, hlc, at }: Moment & { action: OccurrenceAction; input: unknown; changeId: string },
): Promise<{ ok: true } | Refused> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return refuse("invalid");
  const { id, occurrenceDate = "", newTaskId } = parsed.data;
  const before = await stateOf(tx, userId, id);
  if (!before.row) return refuse(null);
  if (before.row.deletedAt) return refuse("out_of_date");
  // Of two devices that move the same occurrence, the later one wins.
  const movedAt = before.row.clocks[occurrenceClock(occurrenceDate)];
  if (action === "moveOccurrence" && movedAt && movedAt >= hlc) return { ok: true };

  const service: Service = SERVICES[action];
  // Only "undo" names another change.
  const own = action === "undo" ? {} : { changeId };
  const result = await service(userId, { ...parsed.data, ...own }, { db: tx, now: at });
  if (!result.ok) return refuse(result.error === "not_found" ? "invalid" : result.error);

  const after = await stateOf(tx, userId, id);
  if (after.row && !isDeepStrictEqual(before, after)) {
    // For the next occurrence all subtasks begin anew, also for a tick that was made before this and arrives later.
    const isNext = before.repeat?.occurrenceDate !== after.repeat?.occurrenceDate;
    const ticked = [...after.completed].filter(([row, time]) => (isNext && row !== id) || before.completed.get(row) !== time);
    await stampTasks(tx, userId, ticked.map(([row]) => row), ["completed"], hlc);
    await stampTasks(tx, userId, [id], ["dates", ...(action === "moveOccurrence" ? [occurrenceClock(occurrenceDate)] : [])], hlc);
    await forgetPastMoves(tx, userId, id);
  }
  const copyId = "copy" in result ? (result.copy as { id: string } | null)?.id : action === "changeLaterOccurrences" && newTaskId;
  if (copyId) {
    const copies = [...(await findCompletedTimes(tx, userId, copyId)).keys()];
    await stampTasks(tx, userId, copies, ["completed"], hlc);
    await stampTasks(tx, userId, [copyId], ["dates"], hlc);
  }
  return { ok: true };
}

/** Clocks of occurrences that are over would only pile up. */
async function forgetPastMoves(tx: Db, userId: string, id: string): Promise<void> {
  const { row, repeat } = await stateOf(tx, userId, id);
  if (!row) return;
  const open = new Set(repeat?.touched.map((each) => occurrenceClock(each.originalDate)));
  const isPast = (key: string) =>
    key.startsWith("occurrence:") && !open.has(key) && (!repeat || key < occurrenceClock(repeat.repeatsFrom));
  const clocks = Object.entries(row.clocks);
  const kept = clocks.filter(([key]) => !isPast(key));
  if (kept.length < clocks.length) await updateSyncedTask(tx, userId, id, { fieldClocks: Object.fromEntries(kept) });
}
