import type { ListedTask, Task, TaskDetail } from "@/modules/tasks/domain/tasks";
import type { CompletedCursor, OpenCursor, TaggedCursor, TaskPage } from "@/modules/tasks/service/task-pages";
import {
  compareCompleted,
  compareOpen,
  compareTagged,
  isCompleted,
  type ListState,
  type StoredTask,
  type TaskState,
  withoutTag,
} from "./task-state";

/** What the server sends along with the page of a list. */
export type ListSnapshot = {
  kind: "list";
  listId: string;
  open: TaskPage<OpenCursor>;
  openCount: number;
  completedCount: number;
};

/** What the server sends along with the page of a tag. */
export type TagSnapshot = { kind: "tag"; tagId: string; page: TaskPage<TaggedCursor>; count: number };

/** The open tasks of every list, for the sidebar. */
export type CountsSnapshot = { kind: "counts"; open: Record<string, number> };

export type Snapshot = ListSnapshot | TagSnapshot | CountsSnapshot;

/** Whether what the browser has of this task is newer than what is coming in. */
type IsNewer = (task: { id: string; parentId: string | null }) => boolean;

/** `null` is the end of the list, and `undefined` is before its first task. */
function furthest<Cursor>(
  a: Cursor | null | undefined,
  b: Cursor | null,
  order: (a: Cursor, b: Cursor) => number,
): Cursor | null {
  if (a === null || b === null) return null;
  return a !== undefined && order(a, b) > 0 ? a : b;
}

/**
 * A page is all there is between its two ends, so a task that the browser has there and the page does not, is gone,
 * or what `leave` makes of it. Tasks outside those ends stay as they are.
 */
function mergePage(
  state: TaskState,
  page: ListedTask[],
  isInRange: (task: StoredTask) => boolean,
  isNewer: IsNewer,
  leave?: (task: StoredTask) => StoredTask,
): Map<string, StoredTask> {
  const tasks = new Map(state.tasks);
  const ids = new Set(page.map((task) => task.id));
  for (const task of state.tasks.values()) {
    if (ids.has(task.id) || !isInRange(task) || isNewer(task)) continue;
    if (leave) tasks.set(task.id, leave(task));
    else tasks.delete(task.id);
  }
  for (const task of page) {
    if (!isNewer(task)) tasks.set(task.id, { ...tasks.get(task.id), ...task });
  }
  return tasks;
}

const NOTHING_NEWER: IsNewer = () => false;
const emptyList: ListState = { openCount: 0, completedCount: 0 };

function withList(state: TaskState, listId: string, change: Partial<ListState>): TaskState["lists"] {
  return new Map(state.lists).set(listId, { ...emptyList, ...state.lists.get(listId), ...change });
}

export function receiveOpenPage(
  state: TaskState,
  listId: string,
  after: OpenCursor | undefined,
  { tasks, next }: TaskPage<OpenCursor>,
  isNewer = NOTHING_NEWER,
): TaskState {
  const isInRange = (task: StoredTask) =>
    task.listId === listId &&
    task.parentId === null &&
    !isCompleted(task) &&
    (!after || compareOpen(task, after) > 0) &&
    (!next || compareOpen(task, next) <= 0);
  const openNext = furthest(state.lists.get(listId)?.openNext, next, compareOpen);
  return {
    ...state,
    tasks: mergePage(state, tasks, isInRange, isNewer),
    lists: withList(state, listId, { openNext }),
  };
}

export function receiveCompletedPage(
  state: TaskState,
  listId: string,
  after: CompletedCursor | undefined,
  { tasks, next }: TaskPage<CompletedCursor>,
): TaskState {
  const isInRange = (task: StoredTask) =>
    task.listId === listId &&
    task.parentId === null &&
    isCompleted(task) &&
    (!after || compareCompleted(task, after) > 0) &&
    (!next || compareCompleted(task, next) <= 0);
  const completedNext = furthest(state.lists.get(listId)?.completedNext, next, compareCompleted);
  return {
    ...state,
    tasks: mergePage(state, tasks, isInRange, NOTHING_NEWER),
    lists: withList(state, listId, { completedNext }),
  };
}

/** A task that the page does not have lost the tag. It may well be in its list still. */
export function receiveTaggedPage(
  state: TaskState,
  tagId: string,
  after: TaggedCursor | undefined,
  { tasks, next }: TaskPage<TaggedCursor>,
  isNewer = NOTHING_NEWER,
): TaskState {
  const isInRange = (task: StoredTask) =>
    task.tagIds.includes(tagId) &&
    (!after || compareTagged(task, after) > 0) &&
    (!next || compareTagged(task, next) <= 0);
  const tag = state.tags.get(tagId);
  return {
    ...state,
    tasks: mergePage(state, tasks, isInRange, isNewer, (task) => withoutTag(task, tagId)),
    tags: new Map(state.tags).set(tagId, { count: tag?.count ?? 0, next: furthest(tag?.next, next, compareTagged) }),
  };
}

/** With `isNewer`, the browser made changes just now that the snapshot may have missed. It then keeps its counts too. */
export function receiveSnapshot(state: TaskState, snapshot: Snapshot, isNewer?: IsNewer): TaskState {
  if (snapshot.kind === "counts") {
    let { lists } = state;
    for (const [listId, openCount] of Object.entries(snapshot.open)) {
      if (!isNewer || !lists.has(listId)) lists = withList({ ...state, lists }, listId, { openCount });
    }
    return { ...state, lists };
  }
  if (snapshot.kind === "tag") {
    const { tagId, page, count } = snapshot;
    const next = receiveTaggedPage(state, tagId, undefined, page, isNewer);
    const tag = next.tags.get(tagId);
    if (!tag || (isNewer && state.tags.has(tagId))) return next;
    return { ...next, tags: new Map(next.tags).set(tagId, { ...tag, count }) };
  }
  const { listId, open, openCount, completedCount } = snapshot;
  const next = receiveOpenPage(state, listId, undefined, open, isNewer);
  // A list known from the sidebar only has no completed count yet, so it takes the server's.
  const isKnown = state.lists.get(listId)?.openNext !== undefined;
  if (isNewer && isKnown) return next;
  return { ...next, lists: withList(next, listId, { openCount, completedCount }) };
}

/** Tasks from any list, in no order. What the browser knows of a list stays as it is: there may be others between them. */
export function receiveTasks(state: TaskState, found: StoredTask[]): TaskState {
  const tasks = new Map(state.tasks);
  for (const task of found) tasks.set(task.id, { ...tasks.get(task.id), ...task });
  return { ...state, tasks };
}

export function receiveDetail(state: TaskState, task: TaskDetail, subtasks: Task[]): TaskState {
  const tasks = new Map(state.tasks);
  for (const known of state.tasks.values()) if (known.parentId === task.id) tasks.delete(known.id);
  for (const subtask of subtasks) {
    tasks.set(subtask.id, {
      ...state.tasks.get(subtask.id),
      ...subtask,
      parentTitle: task.title,
      subtaskCount: 0,
      completedSubtaskCount: 0,
    });
  }
  const completedSubtaskCount = subtasks.filter((subtask) => subtask.completedAt).length;
  tasks.set(task.id, { ...task, subtaskCount: subtasks.length, completedSubtaskCount });
  return { ...state, tasks };
}
