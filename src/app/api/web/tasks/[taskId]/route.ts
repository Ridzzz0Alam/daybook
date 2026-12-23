import { getTask } from "@/modules/tasks/service/task-pages";
import { respond } from "../../respond";

/** One task with its notes and subtasks. */
export async function GET(_request: Request, { params }: RouteContext<"/api/web/tasks/[taskId]">) {
  const { taskId } = await params;
  return respond((userId) => getTask(userId, { id: taskId }));
}
