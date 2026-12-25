import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { folders, listColumns, lists } from "./schema";

type Clocks = Readonly<Record<string, string>>;

const TABLES = { folder: folders, list: lists, column: listColumns };

type Kind = keyof typeof TABLES;

const own = (kind: Kind, userId: string, id: string) => and(eq(TABLES[kind].userId, userId), eq(TABLES[kind].id, id));

/** Locks a folder, list or column, in the trash or not, and gives its clocks. */
export async function lockClocks(tx: Db, userId: string, kind: Kind, id: string): Promise<Clocks | undefined> {
  const table = TABLES[kind];
  const [row] = await tx.select({ clocks: table.fieldClocks }).from(table).where(own(kind, userId, id)).for("no key update");
  return row?.clocks;
}

type Change = { fieldClocks: Clocks; name?: string; position?: string; folderId?: string | null; view?: "list" | "board" };

/** For something in the trash too. */
export async function updateSynced(tx: Db, userId: string, kind: Kind, id: string, change: Change): Promise<void> {
  await tx.update(TABLES[kind]).set(change).where(own(kind, userId, id));
}

export async function readFolders(db: Db, userId: string, ids: string[]) {
  return db.select().from(folders).where(and(eq(folders.userId, userId), inArray(folders.id, ids)));
}

export async function readLists(db: Db, userId: string, ids: string[]) {
  return db.select().from(lists).where(and(eq(lists.userId, userId), inArray(lists.id, ids)));
}

export async function readColumns(db: Db, userId: string, ids: string[]) {
  return db.select().from(listColumns).where(and(eq(listColumns.userId, userId), inArray(listColumns.id, ids)));
}

/** The Inbox of a user, if there is one yet. */
export async function findInboxId(db: Db, userId: string): Promise<string | undefined> {
  const [row] = await db.select({ id: lists.id }).from(lists).where(and(eq(lists.userId, userId), eq(lists.isInbox, true)));
  return row?.id;
}

/** Whether a list is there, and whether it is in the trash. */
export async function findListState(db: Db, userId: string, id: string) {
  const [row] = await db
    .select({ isInbox: lists.isInbox, deletedAt: lists.deletedAt })
    .from(lists)
    .where(and(eq(lists.userId, userId), eq(lists.id, id)));
  return row && { isInbox: row.isInbox, isTrashed: row.deletedAt !== null };
}
