import type { Moment } from "@/modules/sync/domain/store";
import type { Draft } from "./draft";
import { inTrash } from "./task-fields";

/* The trash, as `src/modules/trash/service/in-transaction.ts` does it. */

export const inboxOf = (draft: Draft): string | undefined => draft.all("list").find(({ fields }) => fields.isInbox)?.id;

const isLive = (draft: Draft, listId: string) => draft.get("list", listId)?.fields.trashed === false;

function stampTrashedWith(draft: Draft, id: string, hlc: string): void {
  for (const task of draft.tasksBy("trash", id)) draft.stamp(task.id, ["trash"], hlc);
}

/** A task that went to the trash with something else becomes one that the user put there. */
function split(draft: Draft, id: string, trashedWith: string): void {
  for (const { id: other, fields } of draft.tasksBy("trash", trashedWith)) {
    if (other === id || fields.parentId === id) draft.changeTask(other, { trashedWith: id });
  }
}

export function setTaskTrashed(draft: Draft, id: string, isTrashed: boolean, { hlc, at }: Moment): void {
  const task = draft.task(id);
  if (!task) return;
  const { trashedWith } = task.fields;
  if (isTrashed ? trashedWith === id : trashedWith === null) return;
  if (trashedWith && trashedWith !== id) split(draft, id, trashedWith);
  if (isTrashed && !trashedWith) {
    for (const each of [task, ...draft.tasksBy("parent", id)]) {
      if (!each.fields.trashed) draft.changeTask(each.id, inTrash(at.toISOString(), id));
    }
  }
  stampTrashedWith(draft, id, hlc);
  if (!isTrashed) restore(draft, id);
}

function restore(draft: Draft, id: string): void {
  const fields = draft.task(id)?.fields;
  if (!fields) return;
  const listId = isLive(draft, fields.listId) ? fields.listId : (inboxOf(draft) ?? fields.listId);
  const changesList = listId !== fields.listId;
  if (changesList || (fields.parentId && draft.task(fields.parentId)?.fields.trashed !== false)) {
    draft.changeTask(id, { listId, position: draft.position(listId, { place: "start" }), parentId: null, columnId: null });
    if (changesList) moveSubtasks(draft, id, listId);
  }
  restoreTrashedWith(draft, id);
}

function restoreTrashedWith(draft: Draft, id: string): void {
  for (const task of draft.tasksBy("trash", id)) draft.changeTask(task.id, inTrash(null, null));
}

/** Subtasks are always in the list of their task. */
export function moveSubtasks(draft: Draft, parentId: string, listId: string): void {
  for (const { id } of draft.tasksBy("parent", parentId)) draft.changeTask(id, { listId, columnId: null });
}

/** A task that is in the trash only because of its list comes back if it was moved to one that is not. */
export function restoreMovedTask(draft: Draft, id: string, moment: Moment): void {
  const fields = draft.task(id)?.fields;
  if (!fields?.trashedWith || fields.trashedWith === id || fields.parentId) return;
  if (isLive(draft, fields.listId)) setTaskTrashed(draft, id, false, moment);
}

export function setListTrashed(draft: Draft, id: string, isTrashed: boolean, { hlc, at }: Moment): void {
  if (draft.get("list", id)?.fields.trashed === isTrashed) return;
  const deletedAt = isTrashed ? at.toISOString() : null;
  draft.change("list", id, inTrash(deletedAt, deletedAt && id));
  if (isTrashed) {
    for (const task of draft.tasksBy("list", id)) if (!task.fields.trashed) draft.changeTask(task.id, inTrash(deletedAt, id));
  }
  stampTrashedWith(draft, id, hlc);
  if (!isTrashed) restoreTrashedWith(draft, id);
}
