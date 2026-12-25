import type { Db } from "@/lib/db/client";
import type { DeletionCursor } from "@/lib/db/deletion";
import { deleteColumnRow, findColumn } from "../db/column-queries";
import { findLiveListIds, insertInbox, lockListOrder, lockLiveLists } from "../db/queries";
import { findInboxId, findListState } from "../db/sync-queries";
import {
  type AnyList,
  deleteTrashedListRow,
  deleteTrashedListRows,
  findListNames,
  findTrashedLists,
  lockAllLists,
  lockAnyListAndInbox,
  setListDeleted,
} from "../db/trash-queries";

/** Whether the user has this list, outside the trash. The Inbox counts. */
export async function hasList(db: Db, userId: string, listId: string): Promise<boolean> {
  return (await findLiveListIds(db, userId, [listId])).length > 0;
}

/**
 * Makes changes to the order of these lists' tasks take turns until the transaction ends (ADR 0010). False if one of
 * them is not there. A transaction calls this once, with every list it needs: that is what rules out deadlocks.
 */
export async function lockLists(tx: Db, userId: string, listIds: string[]): Promise<boolean> {
  const ids = [...new Set(listIds)];
  return (await lockLiveLists(tx, userId, ids)).length === ids.length;
}

/** The id of the Inbox, which is created the first time. */
export async function ensureInbox(db: Db, userId: string): Promise<string> {
  const found = await findInboxId(db, userId);
  if (found) return found;
  await insertInbox(db, userId);
  const added = await findInboxId(db, userId);
  if (!added) throw new Error("The Inbox is missing right after creating it");
  return added;
}

/** Whether the user has this list, in the trash or not, and what kind it is. */
export async function getListState(
  db: Db,
  userId: string,
  listId: string,
): Promise<{ isInbox: boolean; isTrashed: boolean } | undefined> {
  return findListState(db, userId, listId);
}

/** The list that a column belongs to, in the trash or not. The caller holds the lock on it. */
export async function getColumnList(tx: Db, userId: string, columnId: string): Promise<string | undefined> {
  return (await findColumn(tx, userId, columnId))?.listId;
}

/** Whether this list of the user has this column. */
export async function hasColumn(db: Db, userId: string, listId: string, columnId: string): Promise<boolean> {
  return (await findColumn(db, userId, columnId))?.listId === listId;
}

/**
 * Locks the list that a column belongs to, which never changes, and gives its id. Nothing if the column is not there or
 * its list is in the trash.
 */
export async function lockColumnList(tx: Db, userId: string, columnId: string): Promise<string | undefined> {
  const column = await findColumn(tx, userId, columnId);
  return column && (await lockLists(tx, userId, [column.listId])) ? column.listId : undefined;
}

/** The caller holds the list's lock, and has taken every task out of the column. False if it is not there. */
export async function deleteEmptyColumn(tx: Db, userId: string, columnId: string): Promise<boolean> {
  return deleteColumnRow(tx, userId, columnId);
}

export type ListAndInbox = { list: AnyList; inboxId: string };

/**
 * Like `lockLists`, for one list that may be in the trash, and the Inbox: the trash moves tasks there. Nothing if the
 * list is not there.
 */
export async function lockListAndInbox(tx: Db, userId: string, listId: string): Promise<ListAndInbox | undefined> {
  let rows = await lockAnyListAndInbox(tx, userId, listId);
  const list = rows.find((row) => row.id === listId);
  if (!list) return undefined;
  if (!rows.some((row) => row.isInbox)) {
    await insertInbox(tx, userId);
    rows = await lockAnyListAndInbox(tx, userId, listId);
  }
  const inbox = rows.find((row) => row.isInbox);
  if (!inbox) throw new Error("The Inbox is missing right after creating it");
  return { list, inboxId: inbox.id };
}

/**
 * Locks every list of the user. The lock on their order comes first: deleting a folder takes that one, and then changes
 * several lists in no particular order.
 */
export async function lockEveryList(tx: Db, userId: string): Promise<void> {
  await lockListOrder(tx, userId);
  await lockAllLists(tx, userId);
}

/** The caller holds the list's lock, for this and the next two, and takes care of its tasks. */
export async function moveListToTrash(tx: Db, userId: string, listId: string, deletedAt: Date): Promise<void> {
  await setListDeleted(tx, userId, listId, deletedAt);
}

export async function takeListOutOfTrash(tx: Db, userId: string, listId: string): Promise<void> {
  await setListDeleted(tx, userId, listId, null);
}

export async function deleteTrashedList(tx: Db, userId: string, listId: string): Promise<void> {
  await deleteTrashedListRow(tx, userId, listId);
}

export async function deleteTrashedLists(tx: Db, userId: string): Promise<void> {
  await deleteTrashedListRows(tx, userId);
}

export type TrashedList = { id: string; name: string; deletedAt: Date };

/** Lists in the trash, most recently deleted first. */
export async function getTrashedLists(
  db: Db,
  userId: string,
  after: DeletionCursor | undefined,
  limit: number,
): Promise<TrashedList[]> {
  const rows = await findTrashedLists(db, userId, after, limit);
  return rows.flatMap(({ deletedAt, ...list }) => (deletedAt ? [{ ...list, deletedAt }] : []));
}

/** The names of these lists by id, and whether each is in the trash. */
export async function getListNames(
  db: Db,
  userId: string,
  ids: string[],
): Promise<Map<string, { name: string; isDeleted: boolean }>> {
  const rows = ids.length > 0 ? await findListNames(db, userId, ids) : [];
  return new Map(rows.map(({ id, name, deletionId }) => [id, { name, isDeleted: deletionId !== null }]));
}
