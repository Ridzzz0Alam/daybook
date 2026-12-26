import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { columnFieldsSchema, folderFieldsSchema, listFieldsSchema, REQUIRED_FIELDS } from "@/modules/lists/domain/synced";
import { type Fields, type Merged, mergeFields, tagClock } from "@/modules/sync/domain/merge";
import type { FieldsPushed, SyncedEntity } from "@/modules/sync/domain/protocol";
import type { Moment } from "@/modules/sync/domain/store";
import { tagFieldsSchema } from "@/modules/tags/domain/tags";
import { newRepeat, startOfRepeat } from "@/modules/tasks/domain/repeats";
import { datesIn, hasDates, NO_DATES, sameDates } from "@/modules/tasks/domain/schedule";
import { parseTaskFields, REQUIRED_TASK_FIELDS, type SyncedTaskFields } from "@/modules/tasks/domain/synced";
import type { Draft } from "./draft";
import { completedAt, inTrash, NEW_TASK, repeatIn, repeating, type TaskFields, withDates } from "./task-fields";
import { inboxOf, moveSubtasks, restoreMovedTask, setListTrashed, setTaskTrashed } from "./trash";

/* A change of fields, as `src/modules/sync/service/apply.ts` and the store of each module do it. `false`: the server will refuse it. */

type Apply = { draft: Draft; id: string; merged: Merged; moment: Moment; isNew: boolean };

type Kind = {
  parse(fields: Fields): Fields | null;
  /** Without these, it cannot be created. */
  required: readonly string[];
  apply(change: Apply): boolean;
};

export function applyFields(draft: Draft, change: FieldsPushed, moment: Moment): boolean {
  const { entity } = change;
  const kind = KINDS[entity];
  const id = entity === "tag" ? now(draft, change.entityId) : change.entityId;
  const fields = kind.parse(change.fields);
  const row = draft.get(entity, id);
  const merged = fields && mergeFields(entity, row?.clocks ?? {}, { fields: withTagsNow(draft, fields), hlc: moment.hlc });
  if (!merged) return false;
  if (!row && !kind.required.every((field) => Object.hasOwn(merged.fields, field))) return false;
  return kind.apply({ draft, id, merged, moment, isNew: !row });
}

const now = (draft: Draft, tagId: string) => draft.mergedTags.get(tagId) ?? tagId;

function withTagsNow(draft: Draft, fields: Fields): Fields {
  if (!fields.tags || draft.mergedTags.size === 0) return fields;
  return { ...fields, tags: Object.fromEntries(Object.entries(fields.tags).map(([id, isOn]) => [now(draft, id), isOn])) };
}

const folder: Kind = {
  parse: (fields) => folderFieldsSchema.safeParse(fields).data ?? null,
  required: REQUIRED_FIELDS.folder,
  apply({ draft, id, merged: { fields, clocks }, isNew }) {
    if (isNew) draft.put({ entity: "folder", id, fields, clocks });
    else draft.change("folder", id, fields, clocks);
    return true;
  },
};

const list: Kind = {
  parse: (fields) => listFieldsSchema.safeParse(fields).data ?? null,
  required: REQUIRED_FIELDS.list,
  apply({ draft, id, merged: { fields, clocks }, moment, isNew }) {
    const { trashed, ...rest } = fields;
    // The Inbox keeps its name and its place.
    if (draft.get("list", id)?.fields.isInbox && ["trashed", "name", "position"].some((name) => Object.hasOwn(fields, name))) return false;
    // A folder that is not there any more counts as none.
    const folderId = rest.folderId && !draft.get("folder", String(rest.folderId)) ? null : rest.folderId;
    const change = folderId === undefined ? rest : { ...rest, folderId };
    if (isNew) draft.put({ entity: "list", id, fields: { view: "list", isInbox: false, ...inTrash(null, null), ...change }, clocks });
    else draft.change("list", id, change, clocks);
    if (typeof trashed === "boolean") setListTrashed(draft, id, trashed, moment);
    return true;
  },
};

const column: Kind = {
  parse: (fields) => columnFieldsSchema.safeParse(fields).data ?? null,
  required: REQUIRED_FIELDS.column,
  apply({ draft, id, merged: { fields, clocks }, isNew }) {
    if (isNew) {
      if (!draft.get("list", String(fields.listId))) return false;
      draft.put({ entity: "column", id, fields, clocks });
      return true;
    }
    // A column never goes to another list.
    const listId = draft.get("column", id)?.fields.listId;
    draft.change("column", id, { ...fields, listId }, clocks);
    return true;
  },
};

const tag: Kind = {
  parse: (fields) => tagFieldsSchema.safeParse(fields).data ?? null,
  required: ["name"],
  apply({ draft, id, merged: { fields, clocks }, isNew }) {
    const name = fields.name === undefined ? undefined : String(fields.name).toLowerCase();
    const taken = draft.all("tag").find((other) => String(other.fields.name).toLowerCase() === name);
    if (isNew && taken) draft.mergedTags.set(id, taken.id);
    else if (isNew) draft.put({ entity: "tag", id, fields, clocks });
    else if (taken && taken.id !== id) return false;
    else draft.change("tag", id, fields, clocks);
    return true;
  },
};

const noteVersion: Kind = {
  parse: ({ dismissed }) => (typeof dismissed === "boolean" ? { dismissed } : null),
  required: [],
  apply({ draft, id, merged, isNew }) {
    if (isNew) return false;
    draft.change("noteVersion", id, merged.fields, merged.clocks);
    return true;
  },
};

const task: Kind = {
  parse: parseTaskFields,
  required: REQUIRED_TASK_FIELDS,
  apply(change) {
    const { draft, id, moment } = change;
    const fields: SyncedTaskFields = change.merged.fields;
    if (!(change.isNew ? createTask(change, fields) : updateTask(change, fields))) return false;
    if (fields.listId !== undefined) restoreMovedTask(draft, id, moment);
    if (fields.trashed !== undefined) setTaskTrashed(draft, id, fields.trashed, moment);
    return true;
  },
};

const KINDS: Record<SyncedEntity, Kind> = { folder, list, column, tag, noteVersion, task };

/** Where a task goes that has no parent: to the top of the Inbox if its list is gone, or is in the trash and it was not there before. */
function placeOf(draft: Draft, id: string, fields: SyncedTaskFields, currentListId?: string) {
  const { listId = "", columnId = null, position = "" } = fields;
  const row = draft.get("list", listId);
  if (row && (!row.fields.trashed || listId === currentListId)) {
    const hasColumn = columnId !== null && draft.get("column", columnId)?.fields.listId === listId;
    return { listId, position, columnId: hasColumn ? columnId : null };
  }
  const inboxId = inboxOf(draft);
  const first = inboxId && draft.position(inboxId, { place: "start" }, id);
  return first ? { listId: inboxId, position: first, columnId: null } : null;
}

function createTask(change: Apply, fields: SyncedTaskFields): boolean {
  const { draft, id, merged } = change;
  const { title = "", parentId = null, position = "" } = fields;
  const parent = parentId ? draft.task(parentId) : undefined;
  if (parentId && (!parent || parent.fields.parentId)) return false;
  const place = parent ? { listId: parent.fields.listId, position, columnId: null } : placeOf(draft, id, fields);
  if (!place) return false;
  const created: TaskFields = { ...NEW_TASK, ...place, title, parentId };
  draft.put({ entity: "task", id, fields: created, clocks: merged.clocks });
  if (!changeRest(change, fields, created)) return false;
  // A new subtask of something in the trash goes there with it.
  if (parent) draft.changeTask(id, inTrash(parent.fields.deletedAt, parent.fields.trashedWith));
  return true;
}

function updateTask(change: Apply, fields: SyncedTaskFields): boolean {
  const { draft, id, merged } = change;
  const before = draft.task(id)?.fields;
  if (!before) return false;
  const { title = before.title, position } = fields;
  draft.changeTask(id, { title }, merged.clocks);
  if (position !== undefined && before.parentId) draft.changeTask(id, { position });
  else if (position !== undefined) {
    const place = placeOf(draft, id, fields, before.listId);
    if (!place) return false;
    draft.changeTask(id, place);
    if (place.listId !== before.listId) moveSubtasks(draft, id, place.listId);
  }
  return changeRest(change, fields, before);
}

/** Everything that is the same for a new task and an existing one. `before` is what it was. */
function changeRest({ draft, id, merged, moment }: Apply, fields: SyncedTaskFields, before: TaskFields): boolean {
  const { completed } = fields;
  // For an occurrence there is an action.
  if (completed && fields.rule) return false;
  const { notes = before.notes, priority = before.priority } = fields;
  draft.changeTask(id, { notes, priority });

  // Reopened before the dates and completed after them, because a completed task cannot repeat.
  if (completed === false && before.completed) reopen(draft, id, before);
  if (fields.dueDate !== undefined) {
    const isDone = completed ?? before.completed;
    if (!changeDates(draft, id, isDone ? { ...fields, rule: null } : fields)) return false;
  }
  if (completed && !before.completed) {
    if (draft.task(id)?.fields.rule) return false;
    const done = completedAt(moment.at.toISOString());
    draft.changeTask(id, done);
    for (const subtask of draft.tasksBy("parent", id)) {
      const isWithIt = subtask.fields.trashedWith === before.trashedWith;
      if (subtask.fields.completed || !isWithIt || (subtask.clocks.completed ?? "") >= moment.hlc) continue;
      draft.changeTask(subtask.id, done);
      draft.stamp(subtask.id, ["completed"], moment.hlc);
    }
  }
  changeTags(draft, id, merged);
  return true;
}

/** A completed occurrence becomes an ordinary task, and so do its subtasks. A subtask still belongs to its copy. */
function reopen(draft: Draft, id: string, { parentId, repeatOf }: TaskFields): void {
  draft.changeTask(id, { ...completedAt(null), occurrenceDate: null, repeatOf: parentId ? repeatOf : null });
  for (const subtask of draft.tasksBy("parent", id)) if (subtask.fields.repeatOf) draft.changeTask(subtask.id, { repeatOf: null });
}

function changeDates(draft: Draft, id: string, { rule, ...fields }: SyncedTaskFields): boolean {
  const current = draft.task(id)?.fields;
  if (!current) return false;
  const dates = datesIn({ ...NO_DATES, ...fields });
  if (current.parentId && (hasDates(dates) || rule)) return false;
  const existing = repeatIn(current);
  if (rule) {
    const start = startOfRepeat(rule, dates);
    if (!start || !sameDates(start.dates, dates)) return false;
    const isSame = existing?.rule === writeRule(rule) && existing.startsOn === start.startsOn && existing.occurrenceDate === start.startsOn;
    if (isSame) return true;
    draft.changeTask(id, repeating(newRepeat(rule, start), dates));
  } else draft.changeTask(id, { ...withDates(dates), ...(existing ? { occurrenceDate: null } : {}) });
  draft.undos.set(id, null);
  return true;
}

function changeTags(draft: Draft, id: string, { tags, clocks }: Merged): void {
  const row = draft.task(id);
  if (!row || Object.keys(tags).length === 0) return;
  const next = { ...row.fields.tags };
  const kept = { ...clocks };
  for (const [tagId, isOn] of Object.entries(tags)) {
    if (!isOn) delete next[tagId];
    else if (draft.get("tag", tagId)) next[tagId] = true;
    // A tag that is not there leaves no clock either.
    else delete kept[tagClock(tagId)];
  }
  draft.changeTask(id, { tags: next }, kept);
}
