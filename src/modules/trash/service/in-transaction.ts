import type { Db } from "@/lib/db/client";
import { ensureInbox, getListState, moveListToTrash, takeListOutOfTrash } from "@/modules/lists/service/in-transaction";
import type { Moment } from "@/modules/sync/domain/store";
import {
  getTaskPlace,
  moveListTasksToTrash,
  moveTaskToTrash,
  restoreListTasks,
  restoreTaskInto,
  splitFromTrash,
  stampTrashedWith,
} from "@/modules/tasks/service/in-transaction";

/*
 * The trash for sync, which opens the transaction, holds the locks on all lists of the user, and knows that the thing is there. What goes
 * to the trash or comes back with something else gets the clock of the change too.
 */

export async function setTaskTrashed(
  tx: Db,
  userId: string,
  id: string,
  isTrashed: boolean,
  { hlc, at }: Moment,
): Promise<void> {
  const place = await getTaskPlace(tx, userId, id);
  if (!place || (!isTrashed && place.deletionId === null)) return;
  if (isTrashed) {
    if (place.deletionId) {
      // It went there with something else, and now stays when that comes back.
      if (place.deletionId === id) return;
      await splitFromTrash(tx, userId, id, place.deletionId);
      await stampTrashedWith(tx, userId, id, hlc);
      return;
    }
    await moveTaskToTrash(tx, userId, id, at);
    await stampTrashedWith(tx, userId, id, hlc);
    return;
  }
  // It went to the trash with its list or its task, and comes back without that.
  if (place.deletionId && place.deletionId !== id) await splitFromTrash(tx, userId, id, place.deletionId);
  await stampTrashedWith(tx, userId, id, hlc);
  const list = await getListState(tx, userId, place.listId);
  await restoreTaskInto(tx, userId, id, list && !list.isTrashed ? place.listId : await ensureInbox(tx, userId));
}

/** A task that is in the trash only because of its list comes back if it was moved to one that is not. */
export async function restoreMovedTask(tx: Db, userId: string, id: string, moment: Moment): Promise<void> {
  const place = await getTaskPlace(tx, userId, id);
  if (!place?.deletionId || place.deletionId === id || place.parentId) return;
  const list = await getListState(tx, userId, place.listId);
  if (list && !list.isTrashed) await setTaskTrashed(tx, userId, id, false, moment);
}

export async function setListTrashed(
  tx: Db,
  userId: string,
  id: string,
  isTrashed: boolean,
  { hlc, at }: Moment,
): Promise<void> {
  if ((await getListState(tx, userId, id))?.isTrashed === isTrashed) return;
  if (isTrashed) {
    await moveListToTrash(tx, userId, id, at);
    await moveListTasksToTrash(tx, userId, id, at);
    await stampTrashedWith(tx, userId, id, hlc);
  } else {
    await stampTrashedWith(tx, userId, id, hlc);
    await takeListOutOfTrash(tx, userId, id);
    await restoreListTasks(tx, userId, id);
  }
}
