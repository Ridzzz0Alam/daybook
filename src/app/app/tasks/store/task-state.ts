import { generateKeyBetween } from "fractional-indexing";
import type { LocalDate } from "@/lib/dates/local-date";
import type { StoredRepeat } from "@/modules/tasks/domain/repeats";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import type { ListedTask, Priority } from "@/modules/tasks/domain/tasks";
import type { CompletedCursor, OpenCursor, TaggedCursor } from "@/modules/tasks/service/task-pages";
import type { NeighbourTarget } from "../../shell/neighbours";
import type { SaveResult } from "../actions/save-result";

/** `notes` is there once the task's details were loaded. Subtasks are tasks too, with a `parentId`. */
export type StoredTask = ListedTask & {
  notes?: string;
  parentTitle?: string | null;
  /** What the browser was last told. `knownRepeat` says whether that still counts. */
  repeat?: StoredRepeat | null;
  /** The original dates of occurrences that are being completed. */
  completing?: LocalDate[];
  /** For a row of the calendar that shows a later occurrence of a repeating task. The store has only the task. */
  isLater?: true;
  /** With the copy on the device: a completed occurrence that has no id of the server yet, so nothing about it can be changed. */
  isUnsaved?: true;
  /** With the copy on the device: the clock of the notes. A change of them says which ones the user had. */
  notesClock?: string | null;
};

/** The same for one column of a list's board. */
export type ColumnState = { count: number; next: OpenCursor | null };

/** The cursors say up to where the browser knows a list: `undefined` nothing yet, `null` all of it. */
export type ListState = {
  openCount: number;
  completedCount: number;
  openNext?: OpenCursor | null;
  completedNext?: CompletedCursor | null;
  /** By column id, with `null` for the tasks in none. Only there once the list was shown as a board. */
  columns?: ReadonlyMap<string | null, ColumnState>;
};

/** The same for the tasks of a tag. A tag is only here once its page was opened. */
export type TagState = { count: number; next: TaggedCursor | null };

export type TaskState = {
  tasks: ReadonlyMap<string, StoredTask>;
  lists: ReadonlyMap<string, ListState>;
  tags: ReadonlyMap<string, TagState>;
};

/**
 * One change to a task. It is applied again on top of every newer state, so it must do nothing when the task is gone or
 * already has the change. `settle` is for one of which only the server knows all that it does: once it is saved, that
 * takes the place of `apply`, with the answer.
 */
export type Change = {
  id: string;
  apply: (state: TaskState) => TaskState;
  settle?: (state: TaskState, result: Extract<SaveResult, { status: "saved" }>) => TaskState;
};

const compare = <Value>(a: Value, b: Value) => (a < b ? -1 : a > b ? 1 : 0);

/** The order of open tasks, as the server has it: position by byte, then id. */
export const compareOpen = (a: OpenCursor, b: OpenCursor) => compare(a.position, b.position) || compare(a.id, b.id);

/** The order of completed tasks: the latest first, then id. */
export const compareCompleted = (a: CompletedCursor, b: CompletedCursor) =>
  compare(b.completedAt.getTime(), a.completedAt.getTime()) || compare(a.id, b.id);

/** The order of a tag's tasks: the newest first. A UUIDv7 starts with the time it was made. */
export const compareTagged = (a: TaggedCursor, b: TaggedCursor) => compare(b.id, a.id);

export type CompletedTask = StoredTask & { completedAt: Date };
export const isCompleted = (task: StoredTask): task is CompletedTask => task.completedAt !== null;

/** Tasks past the cursor are left out: there may be others before them that the browser does not know yet. */
const isKnown = <Cursor>(cursor: Cursor | null | undefined, task: Cursor, order: (a: Cursor, b: Cursor) => number) =>
  cursor === null || (cursor !== undefined && order(task, cursor) <= 0);

const ownTasks = (state: TaskState, listId: string) =>
  [...state.tasks.values()].filter((task) => task.listId === listId && task.parentId === null);

/** A list's open tasks in order, as far as the browser knows them. */
export function openTasks(state: TaskState, listId: string): StoredTask[] {
  const next = state.lists.get(listId)?.openNext;
  return ownTasks(state, listId)
    .filter((task) => !isCompleted(task) && isKnown(next, task, compareOpen))
    .sort(compareOpen);
}

/**
 * The open tasks in a column, or in none for `null`. Unlike a list, it also shows what comes after the loaded pages, so
 * that a task added at the end of a long column is there. The pages in between fill the gap when it comes into view.
 */
export const columnTasks = (state: TaskState, listId: string, columnId: string | null): StoredTask[] =>
  ownTasks(state, listId)
    .filter((task) => !isCompleted(task) && task.columnId === columnId)
    .sort(compareOpen);

/** Before the first page is there, these are the ones completed just now: they need not wait for the server. */
export function completedTasks(state: TaskState, listId: string): CompletedTask[] {
  const next = state.lists.get(listId)?.completedNext;
  return ownTasks(state, listId)
    .filter(isCompleted)
    .filter((task) => next === undefined || isKnown(next, task, compareCompleted))
    .sort(compareCompleted);
}

/** The tasks and subtasks with a tag, from every list, as far as the browser knows them. Completed occurrences are left out. */
export function taggedTasks(state: TaskState, tagId: string): StoredTask[] {
  const next = state.tags.get(tagId)?.next;
  return [...state.tasks.values()]
    .filter((task) => task.tagIds.includes(tagId) && !task.repeatOf && isKnown(next, task, compareTagged))
    .sort(compareTagged);
}

/** Open and completed subtasks in order. */
export const subtasksOf = (state: TaskState, parentId: string): StoredTask[] =>
  [...state.tasks.values()].filter((task) => task.parentId === parentId).sort(compareOpen);

/**
 * Puts a task in place of what was there, or takes it away, and keeps the counts of its tags and its list, column or
 * parent right.
 */
export function put(state: TaskState, id: string, after: StoredTask | undefined): TaskState {
  const before = state.tasks.get(id);
  const tasks = new Map(state.tasks);
  const lists = new Map(state.lists);
  const tags = new Map(state.tags);
  const count = (task: StoredTask | undefined, step: 1 | -1) => {
    if (!task) return;
    for (const tagId of task.repeatOf ? [] : task.tagIds) {
      const tag = tags.get(tagId);
      if (tag) tags.set(tagId, { ...tag, count: tag.count + step });
    }
    if (task.parentId) {
      const parent = tasks.get(task.parentId);
      if (!parent) return;
      tasks.set(parent.id, {
        ...parent,
        subtaskCount: parent.subtaskCount + step,
        completedSubtaskCount: parent.completedSubtaskCount + (isCompleted(task) ? step : 0),
      });
      return;
    }
    const list = lists.get(task.listId);
    if (!list) return;
    const field = isCompleted(task) ? "completedCount" : "openCount";
    const column = isCompleted(task) ? undefined : list.columns?.get(task.columnId);
    const columns = column
      ? new Map(list.columns).set(task.columnId, { ...column, count: column.count + step })
      : list.columns;
    lists.set(task.listId, { ...list, columns, [field]: list[field] + step });
  };
  if (after) tasks.set(id, after);
  else tasks.delete(id);
  count(before, -1);
  count(after, 1);
  return { tasks, lists, tags };
}

/** A place before every task of a list. The server chooses the real one; it also knows the tasks not loaded here. */
function firstPosition(state: TaskState, listId: string): string {
  const [first] = ownTasks(state, listId).sort(compareOpen);
  return generateKeyBetween(null, first?.position ?? null);
}

/** A place after every task of a list that the browser knows. */
function lastPosition(state: TaskState, listId: string): string {
  const last = ownTasks(state, listId).sort(compareOpen).at(-1);
  return generateKeyBetween(last?.position ?? null, null);
}

type NewTask = { id: string; title: string } & Partial<TaskDates & Pick<StoredTask, "occurrenceDate" | "repeat">>;

const blank = {
  columnId: null,
  priority: 0,
  completedAt: null,
  ...NO_DATES,
  occurrenceDate: null,
  repeatOf: null,
  tagIds: [] as string[],
  subtaskCount: 0,
  completedSubtaskCount: 0,
  notes: "",
} as const;

/** Adds a task at the top of a list or, with `columnId`, at the end of a column of its board (`null` is "No column"). */
export const addingTask = (listId: string, task: NewTask, columnId?: string | null): Change => ({
  id: task.id,
  apply: (state) =>
    state.tasks.has(task.id)
      ? state
      : put(state, task.id, {
          ...blank,
          ...task,
          listId,
          columnId: columnId ?? null,
          parentId: null,
          parentTitle: null,
          position: columnId === undefined ? firstPosition(state, listId) : lastPosition(state, listId),
        }),
});

export const addingSubtask = (parentId: string, task: NewTask): Change => ({
  id: task.id,
  apply: (state) => {
    const parent = state.tasks.get(parentId);
    if (!parent || state.tasks.has(task.id)) return state;
    const last = subtasksOf(state, parentId).at(-1);
    return put(state, task.id, {
      ...blank,
      ...task,
      listId: parent.listId,
      parentId,
      parentTitle: parent.title,
      position: generateKeyBetween(last?.position ?? null, null),
    });
  },
});

type Edit =
  | { title?: string; notes?: string; priority?: Priority }
  | (TaskDates & Partial<Pick<StoredTask, "occurrenceDate" | "repeat">>);

/** Dates are always replaced together. */
export const editing = (id: string, change: Edit): Change => ({
  id,
  apply: (state) => {
    const task = state.tasks.get(id);
    return task ? put(state, id, { ...task, ...change }) : state;
  },
});

/** Puts a tag on a task, or takes it off. */
export const tagging = (id: string, tagId: string, isOn: boolean): Change => ({
  id,
  apply: (state) => {
    const task = state.tasks.get(id);
    if (!task || task.tagIds.includes(tagId) === isOn) return state;
    return put(state, id, isOn ? { ...task, tagIds: [...task.tagIds, tagId] } : withoutTag(task, tagId));
  },
});

export const withoutTag = (task: StoredTask, tagId: string): StoredTask => ({
  ...task,
  tagIds: task.tagIds.filter((other) => other !== tagId),
});

/** The key right next to `target`, or `undefined` if there is nothing to do. */
function positionNextTo(state: TaskState, task: StoredTask, target: NeighbourTarget): string | undefined {
  let neighbour: string | undefined;
  const others: string[] = [];
  for (const other of state.tasks.values()) {
    if (other.id === task.id || other.listId !== task.listId || other.parentId !== task.parentId) continue;
    others.push(other.position);
    if (other.id === target.id) neighbour = other.position;
  }
  if (neighbour === undefined) return undefined;
  const key = neighbour;
  const isAfter = target.place === "after";
  const beyond = others
    .filter((position) => (isAfter ? position > key : position < key))
    .reduce<string | null>((a, b) => (a === null || (isAfter ? b < a : b > a) ? b : a), null);
  const [low, high] = isAfter ? [key, beyond] : [beyond, key];
  const isThere = (low === null || task.position > low) && (high === null || task.position < high);
  return isThere ? undefined : generateKeyBetween(low, high);
}

/**
 * Moves a task next to another one with the same list and parent. With `columnId`, also to that column of the board;
 * without a `target` it keeps its place in the list.
 */
export const moving = (id: string, target: NeighbourTarget | undefined, columnId?: string | null): Change => ({
  id,
  apply: (state) => {
    const task = state.tasks.get(id);
    if (!task) return state;
    const position = (target && positionNextTo(state, task, target)) ?? task.position;
    const moved = { ...task, position, columnId: columnId === undefined ? task.columnId : columnId };
    if (moved.position === task.position && moved.columnId === task.columnId) return state;
    const next = put(state, id, moved);
    const cursor = task.parentId ? null : state.lists.get(task.listId)?.openNext;
    const neighbour = target && state.tasks.get(target.id);
    // Moved after the last task that the browser knows. Nothing is between the two, so it knows the list up to here. A
    // board also shows tasks further down, and next to one of those there may be others.
    const isNextToKnown = cursor && neighbour && compareOpen(neighbour, cursor) <= 0;
    return isNextToKnown && compareOpen(moved, cursor) > 0 ? withOpenNext(next, moved) : next;
  },
});

function withOpenNext(state: TaskState, { id, listId, position }: StoredTask): TaskState {
  const list = state.lists.get(listId);
  if (!list) return state;
  return { ...state, lists: new Map(state.lists).set(listId, { ...list, openNext: { position, id } }) };
}

/** Moves a task to the top of another list, and its subtasks with it. */
export const movingToList = (id: string, listId: string): Change => ({
  id,
  apply: (state) => {
    const task = state.tasks.get(id);
    if (!task || task.listId === listId) return state;
    const moved = put(state, id, { ...task, listId, columnId: null, position: firstPosition(state, listId) });
    return subtasksOf(state, id).reduce((next, subtask) => put(next, subtask.id, { ...subtask, listId }), moved);
  },
});

/** Gives a task the place that the server chose. */
export function placeTask(state: TaskState, id: string, position: string): TaskState {
  const task = state.tasks.get(id);
  if (!task) return state;
  const placed = { ...task, position };
  const next = put(state, id, placed);
  const cursor = state.lists.get(task.listId)?.openNext;
  return cursor?.id === id && cursor.position === task.position ? withOpenNext(next, placed) : next;
}

/** Moves a task and its subtasks to the trash. */
export const deleting = (id: string): Change => ({ id, apply: (state) => removeTask(state, id) });

/** For a change that shows only once the server has answered, because only the server knows what it leads to. */
export const waitingFor = (id: string): Change => ({ id, apply: (state) => state });

/** Adds a task that came out of the trash. Its subtasks are only counted: the task detail loads them. */
export function receiveRestored(state: TaskState, task: ListedTask): TaskState {
  const parentTitle = task.parentId ? state.tasks.get(task.parentId)?.title : null;
  return put(state, task.id, { ...state.tasks.get(task.id), ...task, parentTitle });
}

/** For a task that is not there any more. */
export function removeTask(state: TaskState, id: string): TaskState {
  const without = put(state, id, undefined);
  return subtasksOf(state, id).reduce((next, subtask) => put(next, subtask.id, undefined), without);
}
