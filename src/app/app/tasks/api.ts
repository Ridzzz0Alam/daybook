import type { Task, TaskDetail } from "@/modules/tasks/domain/tasks";
import type { CompletedCursor, OpenCursor, TaskPage } from "@/modules/tasks/service/task-pages";

export class NotFoundError extends Error {}

/** JSON has no dates. `completedAt` is the only one in these answers. */
const revive = (key: string, value: unknown) =>
  key === "completedAt" && typeof value === "string" ? new Date(value) : value;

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

export const fetchOpenPage = (listId: string, after?: OpenCursor) =>
  get<TaskPage<OpenCursor>>(listPath(listId, { ...after }));

export const fetchCompletedPage = (listId: string, after?: CompletedCursor) =>
  get<TaskPage<CompletedCursor>>(
    listPath(listId, {
      state: "completed",
      ...(after && { completedAt: after.completedAt.toISOString(), id: after.id }),
    }),
  );

export const fetchTask = (id: string, signal: AbortSignal) =>
  get<{ task: TaskDetail; subtasks: Task[] }>(`/api/web/tasks/${encodeURIComponent(id)}`, signal);
