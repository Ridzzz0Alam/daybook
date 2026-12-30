import { type Db, getDb } from "@/lib/db/client";
import { ensureInbox } from "@/modules/lists/service/in-transaction";
import { findChanges, findCounter } from "../db/queries";
import { type Position, readCursor, writeCursor } from "../domain/cursor";
import type { SyncedEntity } from "../domain/protocol";
import type { SyncedRow } from "../domain/store";
import { STORES } from "./stores";

export const PAGE_ROWS = 500;
/** Vercel sends no more than 4.5 MB. Notes can be long, so the number of rows alone does not keep a page below that. */
const PAGE_BYTES = 2_000_000;

export type PulledRow = { entity: SyncedEntity; id: string } & (SyncedRow | { gone: true });

export type PullAnswer =
  | { ok: true; rows: PulledRow[]; cursor: string; hasMore: boolean; serverTime: number }
  | { ok: false; error: "cursor_expired" | "other_user" };

/**
 * What changed since the cursor, or everything without one. `forUser` is the user whose copy the device has. `cursor_expired` also for one
 * that this server did not write, such as after going back to a backup.
 */
export async function pullChanges(
  userId: string,
  { since, forUser }: { since: string | null; forUser: string | null },
): Promise<PullAnswer> {
  if (forUser !== userId) return { ok: false, error: "other_user" };
  const db = getDb();
  const after = since === null ? null : readCursor(since);
  if (since !== null && (!after || after.seq > (await findCounter(db, userId)).last)) {
    return { ok: false, error: "cursor_expired" };
  }
  if (!after) await ensureInbox(db, userId);

  const found = await findChanges(db, userId, after, PAGE_ROWS + 1);
  const { rows, last } = await readRows(db, userId, found.slice(0, PAGE_ROWS), after !== null);
  const position = last ?? after;
  if (!position) throw new Error("There is always an Inbox to pull");
  const hasMore = found.length > PAGE_ROWS || (last !== undefined && last !== found.at(-1));
  return { ok: true, rows, cursor: writeCursor(position), hasMore, serverTime: Date.now() };
}

type Change = Position & { entity: SyncedEntity };

/** The rows as they are now, up to the size of a page, and the last one that is in it. */
async function readRows(db: Db, userId: string, changes: Change[], withGone: boolean) {
  const entities = [...new Set(changes.map((change) => change.entity))];
  const found = new Map(
    await Promise.all(
      entities.map(async (entity) => {
        const ids = changes.filter((change) => change.entity === entity).map((change) => change.id);
        return [entity, await STORES[entity].read(db, userId, ids)] as const;
      }),
    ),
  );

  const rows: PulledRow[] = [];
  let bytes = 0;
  let last: Change | undefined;
  for (const change of changes) {
    const { entity, id } = change;
    const row = found.get(entity)?.get(id);
    if (row) bytes += Buffer.byteLength(JSON.stringify(row));
    if (last && bytes > PAGE_BYTES) break;
    if (row) rows.push({ entity, id, ...row });
    else if (withGone) rows.push({ entity, id, gone: true });
    last = change;
  }
  return { rows, last };
}
