import { uuidv7 } from "@/lib/ids/uuidv7";
import { writeHlc } from "@/modules/sync/domain/hlc";
import type { Clocks, Fields } from "@/modules/sync/domain/merge";
import type { SyncedEntity } from "@/modules/sync/domain/protocol";
import { pullChanges, type PulledRow } from "@/modules/sync/service/pull";
import { pushChanges, type PushResult } from "@/modules/sync/service/push";

/** Minute 0 of a test. An hour ago, so that no clock is ahead. */
export const START = Math.floor(Date.now() / 60_000) * 60_000 - 3_600_000;

export type Change = { id: string; hlc: string } & Record<string, unknown>;

/** A device that says when it did something, and sends it when the test says so. */
export function deviceOf(userId: string, name: string) {
  /** The clock of this device at a minute of the test. */
  const clock = (minute: number, counter = 0) => writeHlc({ millis: START + minute * 60_000, counter, deviceId: name });
  const set = (minute: number, entity: SyncedEntity, entityId: string, fields: Fields, basedOn: string | null = null): Change => ({
    id: uuidv7(),
    hlc: clock(minute),
    entity,
    entityId,
    fields,
    basedOn,
  });
  const act = (minute: number, action: string, input: Fields): Change => ({ id: uuidv7(), hlc: clock(minute), action, input });

  async function send(...changes: Change[]): Promise<PushResult[]> {
    const answer = await pushChanges(userId, { userId, deviceId: name, changes });
    if (!answer.ok) throw new Error(`push answered ${answer.error}`);
    return answer.results;
  }
  /** Sends changes and gives, for each, "done", "merged" or the code of the refusal. */
  const push = async (...changes: Change[]) =>
    (await send(...changes)).map((result) => (result.status === "rejected" ? result.code : result.status));

  return { name, clock, set, act, send, push };
}

export type Copy = Map<string, { fields: Fields; clocks: Clocks }>;

export function takeOver(copy: Copy, rows: PulledRow[]): void {
  for (const row of rows) {
    if ("gone" in row) copy.delete(`${row.entity} ${row.id}`);
    else copy.set(`${row.entity} ${row.id}`, { fields: row.fields, clocks: row.clocks });
  }
}

/** Pulls page after page, and gives the rows and the last cursor. */
export async function pullAll(userId: string, since: string | null = null) {
  const rows: PulledRow[] = [];
  let cursor = since;
  for (;;) {
    const answer = await pullChanges(userId, { since: cursor, forUser: userId });
    if (!answer.ok) throw new Error(`pull answered ${answer.error}`);
    rows.push(...answer.rows);
    cursor = answer.cursor;
    if (!answer.hasMore) return { rows, cursor };
  }
}

/** Everything a new device gets, by kind and id. */
export async function copyOf(userId: string): Promise<Copy> {
  const copy: Copy = new Map();
  takeOver(copy, (await pullAll(userId)).rows);
  return copy;
}

export async function fieldsOf(userId: string, entity: SyncedEntity, id: string): Promise<Fields | undefined> {
  return (await copyOf(userId)).get(`${entity} ${id}`)?.fields;
}

/** The dates of an all-day task, without the rule. */
export const day = (dueDate: string | null) => ({ dueDate, dueAt: null, startDate: null, startAt: null, timeZone: null });

/** The same with the rule, which is the whole group. */
export const due = (dueDate: string | null, rule: string | null = null) => ({ ...day(dueDate), rule });

export const place = (listId: string, position = "a0", parentId: string | null = null, columnId: string | null = null) => ({
  listId,
  parentId,
  columnId,
  position,
});
