import { getCompletedTasks, getOpenTasks } from "@/modules/tasks/service/task-pages";
import { respond } from "../../../respond";

/**
 * A page of a list's tasks: open ones, or with `?state=completed` the completed ones. It starts after the task that
 * `id` and `position` (or `completedAt`) name, or at the beginning. `?column=` asks for the open tasks in one column of the
 * list's board, or with `none` for those in no column. The services check these values.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/web/lists/[listId]/tasks">) {
  const { listId } = await params;
  const query = new URL(request.url).searchParams;
  const after = query.has("id") ? Object.fromEntries(query) : undefined;
  if (query.get("state") === "completed") {
    return respond<object>((userId) => getCompletedTasks(userId, { listId, after }));
  }
  const column = query.get("column");
  const columnId = column === "none" ? null : (column ?? undefined);
  return respond<object>((userId) => getOpenTasks(userId, { listId, columnId, after }));
}
