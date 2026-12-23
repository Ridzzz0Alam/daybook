import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { findPosition, type MoveTarget } from "@/lib/db/ordering";
import type { Column } from "../domain/lists";
import { listColumns } from "./schema";

const columnFields = { id: listColumns.id, listId: listColumns.listId, name: listColumns.name };

function ownColumn(userId: string, id: string) {
  return and(eq(listColumns.userId, userId), eq(listColumns.id, id));
}

/** The columns of all lists, each list's in order. */
export async function findColumns(db: Db, userId: string): Promise<Column[]> {
  return db
    .select(columnFields)
    .from(listColumns)
    .where(eq(listColumns.userId, userId))
    .orderBy(asc(listColumns.listId), asc(listColumns.position), asc(listColumns.id));
}

export async function findColumn(db: Db, userId: string, id: string): Promise<Column | undefined> {
  const [row] = await db.select(columnFields).from(listColumns).where(ownColumn(userId, id));
  return row;
}

/** Returns nothing if the id is taken, by this user or another. */
export async function insertColumn(
  tx: Db,
  userId: string,
  column: Column & { position: string },
): Promise<Column | undefined> {
  const [row] = await tx
    .insert(listColumns)
    .values({ ...column, userId })
    .onConflictDoNothing({ target: listColumns.id })
    .returning(columnFields);
  return row;
}

export async function updateColumn(
  db: Db,
  userId: string,
  id: string,
  change: { name: string } | { position: string },
): Promise<boolean> {
  const rows = await db.update(listColumns).set(change).where(ownColumn(userId, id)).returning({ id: listColumns.id });
  return rows.length > 0;
}

export async function deleteColumnRow(tx: Db, userId: string, id: string): Promise<boolean> {
  const rows = await tx.delete(listColumns).where(ownColumn(userId, id)).returning({ id: listColumns.id });
  return rows.length > 0;
}

/** The key for a place among the columns of a list. */
export function findColumnPosition(tx: Db, userId: string, listId: string, target: MoveTarget, movingId?: string) {
  return findPosition(
    tx,
    {
      table: listColumns,
      id: listColumns.id,
      position: listColumns.position,
      all: and(eq(listColumns.userId, userId), eq(listColumns.listId, listId)),
      visible: undefined,
    },
    target,
    movingId,
  );
}
