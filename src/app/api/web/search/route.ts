import { searchTasks } from "@/modules/tasks/service/search";
import { respond } from "../respond";

/** A page of the tasks that `q` finds. It starts after the task that `id` and `match` name, or at the beginning. */
export async function GET(request: Request) {
  const { q = "", ...after } = Object.fromEntries(new URL(request.url).searchParams);
  return respond((userId) => searchTasks(userId, { query: q, after: "id" in after ? after : undefined }));
}
