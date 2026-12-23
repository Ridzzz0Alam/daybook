import { getTaggedTasks } from "@/modules/tasks/service/task-pages";
import { respond } from "../../../respond";

/** A page of the tasks with a tag. It starts after the task that `id` names, or at the beginning. */
export async function GET(request: Request, { params }: RouteContext<"/api/web/tags/[tagId]/tasks">) {
  const { tagId } = await params;
  const id = new URL(request.url).searchParams.get("id");
  return respond((userId) => getTaggedTasks(userId, { tagId, after: id === null ? undefined : { id } }));
}
