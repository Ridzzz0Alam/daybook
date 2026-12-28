import { INBOX_NAME, type List, type ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { parseHlc } from "@/modules/sync/domain/hlc";
import { compareDeleted, type TrashItem } from "@/modules/trash/domain/trash";
import { compareOpen, type ListState, type StoredTask, type TaskState } from "../../tasks/store/task-state";
import type { Row } from "../device-db";
import { isGuess } from "../predict/occurrences";
import { datesOf, repeatIn, type TaskFields } from "../predict/task-fields";

/** Text of notes that lost against that of another device. `writtenAt` is when. */
export type NoteVersion = { id: string; text: string; writtenAt: Date };

/** Everything that the screens show, made from the copy. The shapes are those that the server sends. `noteVersions` are by task, newest first. */
export type Shown = {
  tasks: TaskState;
  overview: ListOverview;
  tags: Tag[];
  trash: TrashItem[];
  noteVersions: ReadonlyMap<string, readonly NoteVersion[]>;
};

type ListFields = {
  name: string;
  position: string;
  folderId: string | null;
  view: List["view"];
  isInbox: boolean;
  trashed: boolean;
  deletedAt: string | null;
  trashedWith: string | null;
};
type PlacedFields = { name: string; position: string; listId: string };

const inOrder = <Fields extends { position: string }>(rows: { id: string; fields: Fields }[]) =>
  rows.sort((a, b) => compareOpen({ id: a.id, position: a.fields.position }, { id: b.id, position: b.fields.position }));

type Family = { parentTitle: string | null; subtaskCount: number; completedSubtaskCount: number };

const NO_SUBTASKS = { subtaskCount: 0, completedSubtaskCount: 0 };

/** Rows that did not change are the same objects. Their tasks stay the same too, so that the screens need not show them again. */
const made = new WeakMap<Row, StoredTask>();

function taskOf(row: Row, family: Family): StoredTask {
  const known = made.get(row);
  const { parentTitle, subtaskCount, completedSubtaskCount } = family;
  if (
    known?.parentTitle === parentTitle &&
    known.subtaskCount === subtaskCount &&
    known.completedSubtaskCount === completedSubtaskCount
  ) {
    return known;
  }
  const fields = row.fields as TaskFields;
  const { title, notes, priority, listId, parentId, columnId, position, tags, completedAt, occurrenceDate, repeatOf } = fields;
  const task: StoredTask = {
    ...{ id: row.id, title, notes, priority, listId, parentId, columnId, position, occurrenceDate, repeatOf },
    ...datesOf(fields),
    completedAt: completedAt === null ? null : new Date(completedAt),
    tagIds: Object.keys(tags),
    repeat: repeatIn(fields),
    notesClock: row.clocks.notes ?? null,
    ...family,
    ...(isGuess(row.id) && { isUnsaved: true }),
  };
  made.set(row, task);
  return task;
}

const isTrashed = (row: Row) => row.fields.trashed === true;

function tasksIn(rows: Row[]): Map<string, StoredTask> {
  const there = rows.filter((row) => !isTrashed(row));
  const titles = new Map(there.map(({ id, fields }) => [id, (fields as TaskFields).title]));
  const counts = new Map<string, { subtaskCount: number; completedSubtaskCount: number }>();
  for (const { fields } of there) {
    const { parentId, completed } = fields as TaskFields;
    if (!parentId) continue;
    const { subtaskCount, completedSubtaskCount } = counts.get(parentId) ?? NO_SUBTASKS;
    counts.set(parentId, { subtaskCount: subtaskCount + 1, completedSubtaskCount: completedSubtaskCount + (completed ? 1 : 0) });
  }
  return new Map(
    there.map((row) => {
      const { parentId } = row.fields as TaskFields;
      return [row.id, taskOf(row, { parentTitle: (parentId && titles.get(parentId)) || null, ...(counts.get(row.id) ?? NO_SUBTASKS) })];
    }),
  );
}

type CountedList = ListState & { columns: Map<string | null, { count: number; next: null }> };

/** The copy has all of every list, so there are no next pages. */
function countsOf(tasks: Iterable<StoredTask>, { inbox, lists, columns }: ListOverview, tags: Tag[]): Pick<TaskState, "lists" | "tags"> {
  const listStates = new Map(
    [inbox, ...lists].map(({ id }): [string, CountedList] => {
      const own = [null, ...columns.filter(({ listId }) => listId === id).map((column) => column.id)];
      const state = { openCount: 0, completedCount: 0, columns: new Map(own.map((column) => [column, { count: 0, next: null }])) };
      return [id, { ...state, openNext: null, completedNext: null }];
    }),
  );
  const tagStates = new Map(tags.map(({ id }) => [id, { count: 0, next: null }]));
  for (const task of tasks) {
    for (const tagId of task.repeatOf ? [] : task.tagIds) {
      const tag = tagStates.get(tagId);
      if (tag) tag.count += 1;
    }
    const list = task.parentId ? undefined : listStates.get(task.listId);
    if (!list) continue;
    if (task.completedAt) list.completedCount += 1;
    else {
      list.openCount += 1;
      const column = list.columns.get(task.columnId);
      if (column) column.count += 1;
    }
  }
  return { lists: listStates, tags: tagStates };
}

/** What the user put in the trash. What went there with it is only counted. */
function trashIn(tasks: Row[], lists: { id: string; fields: ListFields }[]): TrashItem[] {
  const counts = new Map<string, { tasks: number; subtasks: number }>();
  for (const { id, fields } of tasks) {
    const { trashedWith, parentId } = fields as TaskFields;
    if (!trashedWith || trashedWith === id) continue;
    const count = counts.get(trashedWith) ?? { tasks: 0, subtasks: 0 };
    counts.set(trashedWith, parentId ? { ...count, subtasks: count.subtasks + 1 } : { ...count, tasks: count.tasks + 1 });
  }
  const byId = new Map(lists.map((list) => [list.id, list.fields]));
  const items: TrashItem[] = [];
  for (const { id, fields } of lists) {
    if (!fields.deletedAt || fields.trashedWith !== id) continue;
    items.push({ kind: "list", id, name: fields.name, deletedAt: new Date(fields.deletedAt), taskCount: counts.get(id)?.tasks ?? 0 });
  }
  for (const { id, fields } of tasks) {
    const { title: name, deletedAt, trashedWith, parentId, listId } = fields as TaskFields;
    if (!deletedAt || trashedWith !== id) continue;
    const list = byId.get(listId);
    const place = { listId, listName: list?.name ?? INBOX_NAME, isListDeleted: list?.trashed ?? false };
    const subtaskCount = parentId ? 0 : (counts.get(id)?.subtasks ?? 0);
    items.push({ kind: "task", id, name, deletedAt: new Date(deletedAt), parentId, subtaskCount, ...place });
  }
  return items.sort(compareDeleted);
}

type VersionFields = { taskId: string; text: string; hlc: string | null; dismissed: boolean; createdAt: string };

function noteVersionsIn(rows: { id: string; fields: VersionFields }[]): Shown["noteVersions"] {
  const open = rows.filter(({ fields }) => !fields.dismissed);
  const byTask = Map.groupBy(open, ({ fields }) => fields.taskId);
  const versionOf = ({ id, fields: { text, hlc, createdAt } }: (typeof rows)[number]): NoteVersion => {
    const clock = hlc === null ? null : parseHlc(hlc);
    return { id, text, writtenAt: new Date(clock?.millis ?? createdAt) };
  };
  return new Map([...byTask].map(([taskId, own]) => [taskId, own.map(versionOf).sort((a, b) => b.writtenAt.getTime() - a.writtenAt.getTime())]));
}

/** Nothing as long as there is no Inbox: then the copy is not there yet. */
export function screensFrom(rows: ReadonlyMap<string, Row>): Shown | null {
  const by = Map.groupBy(rows.values(), (row) => row.entity);
  const all = <Fields>(entity: Row["entity"]) => (by.get(entity) ?? []).map(({ id, fields }) => ({ id, fields: fields as Fields }));

  const lists = all<ListFields>("list");
  const listOf = ({ id, fields: { name, folderId, isInbox, view } }: (typeof lists)[number]): List => ({ id, name, folderId, isInbox, view });
  const inbox = lists.find(({ fields }) => fields.isInbox);
  if (!inbox) return null;
  const overview: ListOverview = {
    inbox: listOf(inbox),
    folders: inOrder(all<PlacedFields>("folder")).map(({ id, fields }) => ({ id, name: fields.name })),
    lists: inOrder(lists.filter(({ fields }) => !fields.isInbox && !fields.trashed)).map(listOf),
    columns: inOrder(all<PlacedFields>("column")).map(({ id, fields: { name, listId } }) => ({ id, name, listId })),
  };
  const tags = all<Tag>("tag")
    .map(({ id, fields }) => ({ id, name: fields.name, key: fields.name.toLowerCase() }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.id < b.id ? -1 : 1))
    .map(({ id, name }) => ({ id, name }));

  const taskRows = by.get("task") ?? [];
  const tasks = tasksIn(taskRows);
  return { tasks: { tasks, ...countsOf(tasks.values(), overview, tags) }, overview, tags, trash: trashIn(taskRows, lists), noteVersions: noteVersionsIn(all("noteVersion")) };
}
