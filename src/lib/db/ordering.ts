import { and, eq, gt, lt, max, min, ne, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";
import type { Db } from "./client";

/** Where something goes in an order. Clients never send a position key (ADR 0010). */
export const moveTargetSchema = z.discriminatedUnion("place", [
  z.object({ place: z.literal("after"), id: z.uuidv7() }),
  z.object({ place: z.literal("before"), id: z.uuidv7() }),
  z.object({ place: z.literal("start") }),
  z.object({ place: z.literal("end") }),
]);

export type MoveTarget = z.infer<typeof moveTargetSchema>;

export type OrderedRows = {
  table: PgTable;
  id: PgColumn;
  position: PgColumn;
  /** Every row that has a place in this order, deleted ones included, so that restoring one cannot cause a clash. */
  all: SQL | undefined;
  /** The rows a target may name. */
  visible: SQL | undefined;
};

/**
 * The key for `target`, or `undefined` if the row it names is not there. The caller holds the lock that makes writers
 * to this order take turns; without it, two of them could get the same key.
 */
export async function findPosition(
  db: Db,
  rows: OrderedRows,
  target: MoveTarget,
  movingId?: string,
): Promise<string | undefined> {
  const others = movingId ? ne(rows.id, movingId) : undefined;
  const nearest = async (pick: typeof min | typeof max, where?: SQL) => {
    const [row] = await db.select({ key: pick(rows.position) }).from(rows.table).where(and(rows.all, others, where));
    return row?.key == null ? null : String(row.key);
  };

  if (target.place === "start") return generateKeyBetween(null, await nearest(min));
  if (target.place === "end") return generateKeyBetween(await nearest(max), null);

  const [neighbour] = await db
    .select({ key: rows.position })
    .from(rows.table)
    .where(and(rows.all, rows.visible, others, eq(rows.id, target.id)));
  if (!neighbour) return undefined;
  const key = String(neighbour.key);

  return target.place === "after"
    ? generateKeyBetween(key, await nearest(min, gt(rows.position, key)))
    : generateKeyBetween(await nearest(max, lt(rows.position, key)), key);
}
