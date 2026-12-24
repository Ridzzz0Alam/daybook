import { and, asc, count, desc, eq, gt, isNotNull, isNull, lt, lte, ne, or, type SQL, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import type { DeletionCursor } from "@/lib/db/deletion";
import { tasks } from "./schema";

/** Where a task is, in the trash or not. */
export type TaskPlace = { listId: string; parentId: string | null; deletionId: string | null };

const own = (userId: string, ...conditions: (SQL | undefined)[]) => and(eq(tasks.userId, userId), ...conditions);

/** Everything that was deleted together with the item `deletionId`, itself included. */
const deletedWith = (userId: string, deletionId: string) =>
  own(userId, isNotNull(tasks.deletedAt), eq(tasks.deletionId, deletionId));

export async function findTaskPlace(db: Db, userId: string, id: string): Promise<TaskPlace | undefined> {
  const [row] = await db
    .select({ listId: tasks.listId, parentId: tasks.parentId, deletionId: tasks.deletionId })
    .from(tasks)
    .where(own(userId, eq(tasks.id, id)));
  return row;
}

/** Deletes a task and its subtasks: those that are not in the trash already. */
export async function softDeleteTask(tx: Db, userId: string, id: string, deletedAt: Date): Promise<void> {
  // The task before its subtasks, here and below. Completing a task does the same, and takes no lock on the list.
  for (const which of [eq(tasks.id, id), eq(tasks.parentId, id)]) {
    await tx
      .update(tasks)
      .set({ deletedAt, deletionId: id })
      .where(own(userId, isNull(tasks.deletedAt), which));
  }
}

/** Deletes the tasks of a list that are not in the trash already. */
export async function softDeleteListTasks(tx: Db, userId: string, listId: string, deletedAt: Date): Promise<void> {
  for (const which of [isNull(tasks.parentId), isNotNull(tasks.parentId)]) {
    await tx
      .update(tasks)
      .set({ deletedAt, deletionId: listId })
      .where(own(userId, eq(tasks.listId, listId), isNull(tasks.deletedAt), which));
  }
}

export async function restoreDeletedWith(tx: Db, userId: string, deletionId: string): Promise<void> {
  await tx.update(tasks).set({ deletedAt: null, deletionId: null }).where(deletedWith(userId, deletionId));
}

/** Makes a deleted task or subtask an ordinary task of a list. */
export async function placeDeletedTask(
  tx: Db,
  userId: string,
  id: string,
  to: { listId: string; position: string },
): Promise<void> {
  await tx
    .update(tasks)
    .set({ ...to, parentId: null, columnId: null })
    .where(own(userId, eq(tasks.id, id), isNotNull(tasks.deletedAt)));
}

/** Subtasks of a task that were deleted before it, in order. */
export async function findSubtasksDeletedBefore(tx: Db, userId: string, id: string): Promise<string[]> {
  const rows = await tx
    .select({ id: tasks.id })
    .from(tasks)
    .where(own(userId, eq(tasks.parentId, id), ne(tasks.deletionId, id)))
    .orderBy(asc(tasks.position), asc(tasks.id));
  return rows.map((row) => row.id);
}

/** What was deleted before its list, in order. */
export async function findDeletedBeforeList(tx: Db, userId: string, listId: string) {
  return tx
    .select({ id: tasks.id, parentId: tasks.parentId })
    .from(tasks)
    .where(own(userId, eq(tasks.listId, listId), ne(tasks.deletionId, listId)))
    .orderBy(asc(tasks.position), asc(tasks.id));
}

/** The lowest key among a list's own tasks, those in the trash too. */
export async function findFirstPosition(tx: Db, userId: string, listId: string): Promise<string | null> {
  const [row] = await tx
    .select({ position: tasks.position })
    .from(tasks)
    .where(own(userId, eq(tasks.listId, listId), isNull(tasks.parentId)))
    .orderBy(asc(tasks.position))
    .limit(1);
  return row?.position ?? null;
}

/** `placeDeletedTask` for many tasks in one statement: each id gets the position at the same index. */
export async function placeDeletedTasks(
  tx: Db,
  userId: string,
  listId: string,
  ids: string[],
  positions: string[],
): Promise<void> {
  await tx
    .update(tasks)
    .set({ listId, parentId: null, columnId: null, position: sql`placed.position` })
    .from(sql`unnest(${sql.param(ids)}::uuid[], ${sql.param(positions)}::text[]) as placed(id, position)`)
    .where(own(userId, sql`${tasks.id} = placed.id`, isNotNull(tasks.deletedAt)));
}

/** Moves what was deleted before its list to another list, as it is. */
export async function moveDeletedBeforeList(tx: Db, userId: string, fromId: string, toId: string): Promise<void> {
  await tx
    .update(tasks)
    .set({ listId: toId, columnId: null })
    .where(own(userId, eq(tasks.listId, fromId), isNotNull(tasks.deletedAt), ne(tasks.deletionId, fromId)));
}

/** Completed copies stay when their repeating task is deleted. They can be in any list, and in the trash. */
async function clearRepeatOf(tx: Db, userId: string, toDelete: SQL | undefined): Promise<void> {
  // An array, as in `findFirstOfColumns`, so that Postgres looks the copies up in their index.
  const ids = tx.select({ id: tasks.id }).from(tasks).where(toDelete);
  for (const which of [isNull(tasks.parentId), isNotNull(tasks.parentId)]) {
    await tx
      .update(tasks)
      .set({ repeatOf: null })
      .where(own(userId, sql`${tasks.repeatOf} = any(array(${ids}))`, which));
  }
}

export async function deleteDeletedWith(tx: Db, userId: string, deletionId: string): Promise<void> {
  await clearRepeatOf(tx, userId, deletedWith(userId, deletionId));
  await tx.delete(tasks).where(deletedWith(userId, deletionId));
}

export async function deleteAllDeleted(tx: Db, userId: string): Promise<void> {
  const allDeleted = own(userId, isNotNull(tasks.deletedAt));
  await clearRepeatOf(tx, userId, allDeleted);
  await tx.delete(tasks).where(allDeleted);
}

/** What the user deleted as a task or subtask, most recently deleted first. */
export async function findTrashedTasks(db: Db, userId: string, after: DeletionCursor | undefined, limit: number) {
  // The first condition is implied by the second, and lets Postgres start in the middle of the index.
  const rest =
    after &&
    and(lte(tasks.deletedAt, after.deletedAt), or(lt(tasks.deletedAt, after.deletedAt), gt(tasks.id, after.id)));
  return db
    .select({
      id: tasks.id,
      title: tasks.title,
      listId: tasks.listId,
      parentId: tasks.parentId,
      deletedAt: tasks.deletedAt,
    })
    .from(tasks)
    .where(own(userId, eq(tasks.deletionId, tasks.id), rest))
    .orderBy(desc(tasks.deletedAt), asc(tasks.id))
    .limit(limit);
}

/** For each of these deletions, how many tasks and how many subtasks are in it. */
export async function countDeletedWith(db: Db, userId: string, deletionIds: string[]) {
  return db
    .select({ deletionId: tasks.deletionId, all: count(), subtasks: count(tasks.parentId) })
    .from(tasks)
    .where(own(userId, isNotNull(tasks.deletedAt), sql`${tasks.deletionId} = any(${sql.param(deletionIds)}::uuid[])`))
    .groupBy(tasks.deletionId);
}
