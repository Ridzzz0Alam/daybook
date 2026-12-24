import type { CalendarDays, CalendarTasks, DayRange } from "@/modules/tasks/domain/calendar";
import type { StoredRepeat } from "@/modules/tasks/domain/repeats";
import type { SearchCursor, SearchPage } from "@/modules/tasks/domain/search";
import type { Task, TaskDetail } from "@/modules/tasks/domain/tasks";
import type { CompletedCursor, OpenCursor, TaggedCursor, TaskPage } from "@/modules/tasks/service/task-pages";
import type { TrashPage } from "@/modules/trash/domain/trash";

export class NotFoundError extends Error {}

/** JSON has no dates. These are the only ones in these answers. */
const DATES = new Set(["completedAt", "deletedAt", "dueAt", "startAt"]);
const revive = (key: string, value: unknown) =>
  DATES.has(key) && typeof value === "string" ? new Date(value) : value;

async function get<Data>(path: string, signal?: AbortSignal): Promise<Data> {
  const response = await fetch(path, { signal, cache: "no-store" });
  if (response.status === 401) {
    window.location.replace("/");
    // The page is leaving, so nothing should happen on it any more.
    return new Promise(() => {});
  }
  // A value that is not an id at all comes from an edited address. It names nothing either.
  if (response.status === 404 || response.status === 400) throw new NotFoundError(path);
  if (!response.ok) throw new Error(`${path} answered ${response.status}`);
  return JSON.parse(await response.text(), revive) as Data;
}

const listPath = (listId: string, query: Record<string, string>) =>
  `/api/web/lists/${listId}/tasks?${new URLSearchParams(query)}`;

/** With `columnId`, only the tasks in that column of the board, or in none for `null`. */
export const fetchOpenPage = (listId: string, after?: OpenCursor, columnId?: string | null) =>
  get<TaskPage<OpenCursor>>(
    listPath(listId, { ...(columnId !== undefined && { column: columnId ?? "none" }), ...after }),
  );

export const fetchCompletedPage = (listId: string, after?: CompletedCursor) =>
  get<TaskPage<CompletedCursor>>(
    listPath(listId, {
      state: "completed",
      ...(after && { completedAt: after.completedAt.toISOString(), id: after.id }),
    }),
  );

export const fetchTaggedPage = (tagId: string, after?: TaggedCursor) =>
  get<TaskPage<TaggedCursor>>(`/api/web/tags/${tagId}/tasks?${new URLSearchParams({ ...after })}`);

export const fetchTask = (id: string, signal?: AbortSignal) =>
  get<{ task: TaskDetail; subtasks: Task[]; repeat: StoredRepeat | null }>(`/api/web/tasks/${encodeURIComponent(id)}`, signal);

export const fetchSearch = (query: string, after: SearchCursor | null, signal: AbortSignal) =>
  get<SearchPage>(`/api/web/search?${new URLSearchParams({ q: query, ...after })}`, signal);

export const fetchCalendar = (range: DayRange, signal: AbortSignal) =>
  get<CalendarDays>(`/api/web/calendar?${new URLSearchParams(range)}`, signal);

export const fetchOverdue = (now: Date, signal: AbortSignal) =>
  get<CalendarTasks>(`/api/web/calendar?${new URLSearchParams({ state: "overdue", now: now.toISOString() })}`, signal);

export const fetchTrash = (after: TrashPage["next"]) =>
  get<TrashPage>(
    `/api/web/trash?${new URLSearchParams(after ? { deletedAt: after.deletedAt.toISOString(), id: after.id } : {})}`,
  );
