import { getCalendarTasks, getOverdueTasks } from "@/modules/tasks/service/calendar";
import { respond } from "../respond";

/** The tasks on the days from `from` to `to`, at most 366 of them, or with `?state=overdue` all that are overdue at `now`. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  if (query.get("state") === "overdue") return respond((userId) => getOverdueTasks(userId, { now: query.get("now") }));
  return respond((userId) => getCalendarTasks(userId, { from: query.get("from"), to: query.get("to") }));
}
