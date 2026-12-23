import { getCompletedTasks, getOpenTasks } from "@/modules/tasks/service/task-pages";
import { respond } from "../../../respond";

/**
 * A page of a list's tasks: open ones, or with `?state=completed` the completed ones. It starts after the task that
 * `id` and `position` (or `completedAt`) name, or at the beginning. The services check these values.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/web/lists/[listId]/tasks">) {
  const { listId } = await params;
  const query = new URL(request.url).searchParams;
  const after = query.has("id") ? Object.fromEntries(query) : undefined;
  const read = query.get("state") === "completed" ? getCompletedTasks : getOpenTasks;
  return respond<object>((userId) => read(userId, { listId, after }));
}
