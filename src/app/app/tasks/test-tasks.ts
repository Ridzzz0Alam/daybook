import type { ListedTask } from "@/modules/tasks/domain/tasks";
import { receiveSnapshot } from "./receive";
import type { StoredTask, TaskState } from "./task-state";

/** What the unit tests of the task store share. */
export const LIST = "list-1";

export function row(id: string, extra: Partial<StoredTask> = {}): StoredTask {
  return {
    id,
    listId: LIST,
    parentId: null,
    columnId: null,
    title: id.toUpperCase(),
    priority: 0,
    position: `a${id}`,
    completedAt: null,
    dueDate: null,
    dueAt: null,
    startDate: null,
    startAt: null,
    timeZone: null,
    occurrenceDate: null,
    repeatOf: null,
    tagIds: [],
    subtaskCount: 0,
    completedSubtaskCount: 0,
    ...extra,
  };
}

export const snapshot = (tasks: ListedTask[], counts: { openCount?: number; completedCount?: number } = {}) => ({
  kind: "list" as const,
  listId: LIST,
  open: { tasks, next: null },
  openCount: counts.openCount ?? tasks.length,
  completedCount: counts.completedCount ?? 0,
});

const EMPTY: TaskState = { tasks: new Map(), lists: new Map(), tags: new Map() };

export const stateWith = (tasks: ListedTask[]): TaskState => receiveSnapshot(EMPTY, snapshot(tasks));

export const titles = (tasks: { title: string }[]) => tasks.map((task) => task.title).join("");
