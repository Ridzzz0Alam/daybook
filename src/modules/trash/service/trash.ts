import { z } from "zod";
import { type Db, getDb } from "@/lib/db/client";
import { invalidInput, notFound, type ServiceResult } from "@/lib/service-result";
import {
  deleteTrashedList,
  deleteTrashedLists,
  type ListAndInbox,
  lockEveryList,
  lockListAndInbox,
  moveListToTrash,
  takeListOutOfTrash,
} from "@/modules/lists/service/in-transaction";
import type { ListedTask } from "@/modules/tasks/domain/tasks";
import {
  deleteTrashedListTasks,
  deleteTrashedTask,
  deleteTrashedTasks,
  getListedTask,
  getTaskPlace,
  moveListTasksToTrash,
  moveTaskToTrash,
  restoreListTasks,
  restoreTaskInto,
} from "@/modules/tasks/service/in-transaction";

const idSchema = z.object({ id: z.uuidv7() });

/** `deletionId` is `null` outside the trash, and the item's own id if the user deleted the item itself. */
type LockedTask = ListAndInbox & { id: string; deletionId: string | null };

/**
 * Runs `work` in a transaction that has locked the task's list and the Inbox. If the task moved to another list before
 * the lock was there, this starts again, as `withLockedTask` in the `tasks` module does.
 */
async function withTask<Data extends object>(
  userId: string,
  input: unknown,
  work: (tx: Db, task: LockedTask) => Promise<ServiceResult<Data>>,
): Promise<ServiceResult<Data>> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id } = parsed.data;
  const db = getDb();
  for (;;) {
    const seen = await getTaskPlace(db, userId, id);
    if (!seen) return notFound;
    const result = await db.transaction(async (tx) => {
      const locked = await lockListAndInbox(tx, userId, seen.listId);
      const place = await getTaskPlace(tx, userId, id);
      if (!place) return notFound;
      if (!locked || place.listId !== seen.listId) return "moved";
      return work(tx, { ...locked, id, deletionId: place.deletionId });
    });
    if (result !== "moved") return result;
  }
}

/** Runs `work` in a transaction that has locked the list, in the trash or not, and the Inbox. */
async function withList(
  userId: string,
  input: unknown,
  work: (tx: Db, locked: ListAndInbox) => Promise<ServiceResult>,
): Promise<ServiceResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  return getDb().transaction(async (tx) => {
    const locked = await lockListAndInbox(tx, userId, parsed.data.id);
    return locked && !locked.list.isInbox ? work(tx, locked) : notFound;
  });
}

/** Moves a task and its subtasks to the trash. Doing it again changes nothing, and is no error. */
export async function deleteTask(userId: string, input: unknown): Promise<ServiceResult> {
  return withTask(userId, input, async (tx, { id, deletionId }) => {
    if (deletionId) return deletionId === id ? { ok: true } : notFound;
    await moveTaskToTrash(tx, userId, id, new Date());
    return { ok: true };
  });
}

/** Moves a list and its tasks to the trash. Doing it again changes nothing. The Inbox answers `not_found`. */
export async function deleteList(userId: string, input: unknown): Promise<ServiceResult> {
  return withList(userId, input, async (tx, { list: { id, deletionId } }) => {
    if (deletionId) return { ok: true };
    // One date for all of them, made here: `now()` in Postgres is finer than what a cursor can hold.
    const deletedAt = new Date();
    await moveListToTrash(tx, userId, id, deletedAt);
    await moveListTasksToTrash(tx, userId, id, deletedAt);
    return { ok: true };
  });
}

/**
 * Takes a task out of the trash, with the subtasks deleted with it, to where it was: or to the top of the Inbox if its
 * list is in the trash. A subtask whose task is in the trash becomes an ordinary task. Something deleted as part of
 * another item answers `not_found`: that item is what can be restored.
 */
export async function restoreTask(userId: string, input: unknown): Promise<ServiceResult<{ task: ListedTask }>> {
  return withTask(userId, input, async (tx, { id, deletionId, list, inboxId }) => {
    if (deletionId && deletionId !== id) return notFound;
    if (deletionId) await restoreTaskInto(tx, userId, id, list.deletionId ? inboxId : list.id);
    const task = await getListedTask(tx, userId, id);
    return task ? { ok: true, task } : notFound;
  });
}

/** Takes a list out of the trash with the tasks that were deleted with it, not those deleted before it. */
export async function restoreList(userId: string, input: unknown): Promise<ServiceResult> {
  return withList(userId, input, async (tx, { list: { id, deletionId } }) => {
    if (!deletionId) return { ok: true };
    await takeListOutOfTrash(tx, userId, id);
    await restoreListTasks(tx, userId, id);
    return { ok: true };
  });
}

/** Deletes a task in the trash, and what was deleted with it. There is no way back. */
export async function deleteTaskForGood(userId: string, input: unknown): Promise<ServiceResult> {
  return withTask(userId, input, async (tx, { id, deletionId, list }) => {
    if (deletionId !== id) return notFound;
    await deleteTrashedTask(tx, userId, id, list.id);
    return { ok: true };
  });
}

/**
 * Deletes a list in the trash, and the tasks that were deleted with it. Tasks deleted before it stay in the trash, and
 * move to the top of the Inbox.
 */
export async function deleteListForGood(userId: string, input: unknown): Promise<ServiceResult> {
  return withList(userId, input, async (tx, { list: { id, deletionId }, inboxId }) => {
    if (!deletionId) return notFound;
    await deleteTrashedListTasks(tx, userId, id, inboxId);
    await deleteTrashedList(tx, userId, id);
    return { ok: true };
  });
}

/** Deletes everything in the trash. There is no way back. */
export async function emptyTrash(userId: string): Promise<ServiceResult> {
  return getDb().transaction(async (tx) => {
    await lockEveryList(tx, userId);
    await deleteTrashedTasks(tx, userId);
    await deleteTrashedLists(tx, userId);
    return { ok: true };
  });
}
