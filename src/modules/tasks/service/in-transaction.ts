import { generateNKeysBetween } from "fractional-indexing";
import type { Db } from "@/lib/db/client";
import type { DeletionCursor } from "@/lib/db/deletion";
import { deleteEmptyColumn } from "@/modules/lists/service/in-transaction";
import { clearColumn } from "../db/board-queries";
import { findListedTask, findTask, findTaskPosition, updateSubtasksList } from "../db/queries";
import {
  countDeletedWith,
  deleteAllDeleted,
  deleteDeletedWith,
  findDeletedBeforeList,
  findFirstPosition,
  findSubtasksDeletedBefore,
  findTaskPlace,
  findTrashedTasks,
  moveDeletedBeforeList,
  placeDeletedTask,
  placeDeletedTasks,
  restoreDeletedWith,
  softDeleteListTasks,
  softDeleteTask,
  type TaskPlace,
} from "../db/trash-queries";
import { splitFromTrash as splitRows, stampTrashedWith as stampRows } from "../db/sync-queries";
import type { ListedTask } from "../domain/tasks";

/*
 * For the modules `trash` and `sync`, which open the transaction (ADR 0012). The caller holds the lock on every list that is
 * named here or that the task is in, and has checked that the item is, or is not, in the trash.
 */

/** Where a task is, in the trash or not. */
export async function getTaskPlace(db: Db, userId: string, id: string): Promise<TaskPlace | undefined> {
  return findTaskPlace(db, userId, id);
}

/** A task outside the trash, as a list shows it. */
export async function getListedTask(db: Db, userId: string, id: string): Promise<ListedTask | undefined> {
  return findListedTask(db, userId, id);
}

export async function moveTaskToTrash(tx: Db, userId: string, id: string, deletedAt: Date): Promise<void> {
  await softDeleteTask(tx, userId, id, deletedAt);
}

export async function moveListTasksToTrash(tx: Db, userId: string, listId: string, deletedAt: Date): Promise<void> {
  await softDeleteListTasks(tx, userId, listId, deletedAt);
}

/**
 * Restores a task and what was deleted with it, into `listId`. If that is another list than it was in, or if it is a
 * subtask whose task is in the trash, it becomes an ordinary task at the top.
 */
export async function restoreTaskInto(tx: Db, userId: string, id: string, listId: string): Promise<void> {
  const place = await findTaskPlace(tx, userId, id);
  if (!place) return;
  const changesList = place.listId !== listId;
  if (changesList || (place.parentId && !(await findTask(tx, userId, place.parentId)))) {
    const position = await findTaskPosition(tx, userId, { listId, parentId: null }, { place: "start" });
    if (!position) throw new Error("The start of a list always has a position");
    await placeDeletedTask(tx, userId, id, { listId, position });
    if (changesList) await updateSubtasksList(tx, userId, id, listId);
  }
  await restoreDeletedWith(tx, userId, id);
}

/** Restores the tasks that were deleted with their list. */
export async function restoreListTasks(tx: Db, userId: string, listId: string): Promise<void> {
  await restoreDeletedWith(tx, userId, listId);
}

/** Makes a task that went to the trash with `deletionId`, its list or its task, one that the user put there itself. */
export async function splitFromTrash(tx: Db, userId: string, id: string, deletionId: string): Promise<void> {
  await splitRows(tx, userId, id, deletionId);
}

/** Gives the clock of a change to all tasks that are in the trash with the item `deletionId`. */
export async function stampTrashedWith(tx: Db, userId: string, deletionId: string, hlc: string): Promise<void> {
  await stampRows(tx, userId, deletionId, hlc);
}

/** Deletes a column of this list and keeps its tasks, in no column and in the same order. False if it is not there. */
export async function deleteColumnOf(tx: Db, userId: string, listId: string, columnId: string): Promise<boolean> {
  await clearColumn(tx, userId, listId, columnId);
  return deleteEmptyColumn(tx, userId, columnId);
}

/** Makes these tasks, which stay in the trash, the first ones of a list, in this order. */
async function placeFirst(tx: Db, userId: string, listId: string, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const positions = generateNKeysBetween(null, await findFirstPosition(tx, userId, listId), ids.length);
  await placeDeletedTasks(tx, userId, listId, ids, positions);
}

/** Its subtasks go with it. One that was deleted before it stays in the trash, as an ordinary task. */
export async function deleteTrashedTask(tx: Db, userId: string, id: string, listId: string): Promise<void> {
  await placeFirst(tx, userId, listId, await findSubtasksDeletedBefore(tx, userId, id));
  await deleteDeletedWith(tx, userId, id);
}

/** Deletes the tasks that were deleted with their list. Those deleted before it move to the Inbox, still deleted. */
export async function deleteTrashedListTasks(tx: Db, userId: string, listId: string, inboxId: string): Promise<void> {
  const before = await findDeletedBeforeList(tx, userId, listId);
  // Decided here and not with a join: Postgres compared every row with every other one, which took seconds.
  const kept = new Set(before.map((task) => task.id));
  const withoutParent = before.filter(({ parentId }) => !parentId || !kept.has(parentId));
  await placeFirst(
    tx,
    userId,
    inboxId,
    withoutParent.map((task) => task.id),
  );
  // What is left are subtasks that keep their task.
  await moveDeletedBeforeList(tx, userId, listId, inboxId);
  await deleteDeletedWith(tx, userId, listId);
}

export async function deleteTrashedTasks(tx: Db, userId: string): Promise<void> {
  await deleteAllDeleted(tx, userId);
}

export type TrashedTask = { id: string; title: string; listId: string; parentId: string | null; deletedAt: Date };

/** Tasks and subtasks that the user deleted themselves, most recently deleted first. */
export async function getTrashedTasks(
  db: Db,
  userId: string,
  after: DeletionCursor | undefined,
  limit: number,
): Promise<TrashedTask[]> {
  const rows = await findTrashedTasks(db, userId, after, limit);
  return rows.flatMap(({ deletedAt, ...task }) => (deletedAt ? [{ ...task, deletedAt }] : []));
}

/** By the id of a deleted item: how many rows were deleted with it (a task itself included), and how many are subtasks. */
export async function countTasksDeletedWith(
  db: Db,
  userId: string,
  ids: string[],
): Promise<Map<string, { all: number; subtasks: number }>> {
  const rows = ids.length > 0 ? await countDeletedWith(db, userId, ids) : [];
  return new Map(rows.flatMap(({ deletionId, all, subtasks }) => (deletionId ? [[deletionId, { all, subtasks }]] : [])));
}
