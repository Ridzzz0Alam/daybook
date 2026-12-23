import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { findPosition, type MoveTarget } from "@/lib/db/ordering";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { type Folder, INBOX_NAME, type List } from "../domain/lists";
import { folders, lists } from "./schema";

const listFields = {
  id: lists.id,
  name: lists.name,
  folderId: lists.folderId,
  isInbox: lists.isInbox,
  view: lists.view,
};

const folderFields = { id: folders.id, name: folders.name };

/** One list the user can change: theirs, not in the trash, and not the Inbox. */
function editableList(userId: string, id: string) {
  return and(eq(lists.userId, userId), eq(lists.id, id), eq(lists.isInbox, false), isNull(lists.deletedAt));
}

function liveLists(userId: string, ids: string[]) {
  return and(eq(lists.userId, userId), inArray(lists.id, ids), isNull(lists.deletedAt));
}

function ownFolder(userId: string, id: string) {
  return and(eq(folders.userId, userId), eq(folders.id, id));
}

/**
 * Makes changes to one user's folders, and to the order of their lists, take turns until the transaction ends. It is not
 * a row lock, so it cannot deadlock with tasks moving between lists, which lock list rows.
 */
export async function lockListOrder(tx: Db, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${`lists:${userId}`}, 0))`);
}

/** The Inbox and every other list that is not in the trash, in order. */
export async function findLists(db: Db, userId: string): Promise<List[]> {
  return db
    .select(listFields)
    .from(lists)
    .where(and(eq(lists.userId, userId), isNull(lists.deletedAt)))
    .orderBy(asc(lists.position), asc(lists.id));
}

export async function findList(db: Db, userId: string, id: string): Promise<List | undefined> {
  const [row] = await db.select(listFields).from(lists).where(editableList(userId, id));
  return row;
}

/** Which of these lists exist and are not in the trash. The Inbox counts. */
export async function findLiveListIds(db: Db, userId: string, ids: string[]): Promise<string[]> {
  const rows = await db.select({ id: lists.id }).from(lists).where(liveLists(userId, ids));
  return rows.map((row) => row.id);
}

/** Like `findLiveListIds`, and locks the rows. Always in id order, so that two callers cannot wait for each other. */
export async function lockLiveLists(tx: Db, userId: string, ids: string[]): Promise<string[]> {
  const rows = await tx
    .select({ id: lists.id })
    .from(lists)
    .where(liveLists(userId, ids))
    .orderBy(asc(lists.id))
    .for("no key update");
  return rows.map((row) => row.id);
}

/** Does nothing if the user already has an Inbox: a unique index allows only one, also for two tabs at once. */
export async function insertInbox(db: Db, userId: string): Promise<void> {
  await db
    .insert(lists)
    .values({ id: uuidv7(), userId, name: INBOX_NAME, position: "a0", isInbox: true })
    .onConflictDoNothing();
}

/** Returns nothing if the id is taken, by this user or another. */
export async function insertList(
  db: Db,
  userId: string,
  list: { id: string; name: string; folderId: string | null; position: string },
): Promise<List | undefined> {
  const [row] = await db
    .insert(lists)
    .values({ ...list, userId })
    .onConflictDoNothing({ target: lists.id })
    .returning(listFields);
  return row;
}

export async function updateList(
  db: Db,
  userId: string,
  id: string,
  change: { name: string } | { folderId: string | null; position: string },
): Promise<boolean> {
  const rows = await db.update(lists).set(change).where(editableList(userId, id)).returning({ id: lists.id });
  return rows.length > 0;
}

/** Unlike other changes to a list, this one is for the Inbox too. */
export async function updateListView(db: Db, userId: string, id: string, view: List["view"]): Promise<boolean> {
  const rows = await db.update(lists).set({ view }).where(liveLists(userId, [id])).returning({ id: lists.id });
  return rows.length > 0;
}

/** The key for a place among the user's lists. All folders share one order, so changing folder cannot cause a clash. */
export function findListPosition(tx: Db, userId: string, target: MoveTarget, movingId?: string) {
  return findPosition(
    tx,
    {
      table: lists,
      id: lists.id,
      position: lists.position,
      all: and(eq(lists.userId, userId), eq(lists.isInbox, false)),
      visible: isNull(lists.deletedAt),
    },
    target,
    movingId,
  );
}

export async function findFolders(db: Db, userId: string): Promise<Folder[]> {
  return db
    .select(folderFields)
    .from(folders)
    .where(eq(folders.userId, userId))
    .orderBy(asc(folders.position), asc(folders.id));
}

export async function findFolder(db: Db, userId: string, id: string): Promise<Folder | undefined> {
  const [row] = await db.select(folderFields).from(folders).where(ownFolder(userId, id));
  return row;
}

/** Returns nothing if the id is taken, by this user or another. */
export async function insertFolder(
  db: Db,
  userId: string,
  folder: { id: string; name: string; position: string },
): Promise<Folder | undefined> {
  const [row] = await db
    .insert(folders)
    .values({ ...folder, userId })
    .onConflictDoNothing({ target: folders.id })
    .returning(folderFields);
  return row;
}

export async function updateFolder(
  db: Db,
  userId: string,
  id: string,
  change: { name: string } | { position: string },
): Promise<boolean> {
  const rows = await db.update(folders).set(change).where(ownFolder(userId, id)).returning({ id: folders.id });
  return rows.length > 0;
}

export function findFolderPosition(tx: Db, userId: string, target: MoveTarget, movingId?: string) {
  return findPosition(
    tx,
    {
      table: folders,
      id: folders.id,
      position: folders.position,
      all: eq(folders.userId, userId),
      visible: undefined,
    },
    target,
    movingId,
  );
}

/** Takes every list out of a folder, those in the trash too: they would keep the folder from being deleted. */
export async function emptyFolder(tx: Db, userId: string, folderId: string): Promise<void> {
  await tx
    .update(lists)
    .set({ folderId: null })
    .where(and(eq(lists.userId, userId), eq(lists.folderId, folderId)));
}

export async function deleteFolderRow(tx: Db, userId: string, id: string): Promise<boolean> {
  const rows = await tx.delete(folders).where(ownFolder(userId, id)).returning({ id: folders.id });
  return rows.length > 0;
}
