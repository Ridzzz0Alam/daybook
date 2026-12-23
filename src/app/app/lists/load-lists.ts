import { cache } from "react";
import { requireSession } from "@/modules/auth/service/session";
import { getListOverview } from "@/modules/lists/service/lists";
import { getOpenTaskCounts } from "@/modules/tasks/service/task-pages";

/** The signed-in user's Inbox, folders and lists. The sidebar and the page both need them; one request reads them once. */
export const loadLists = cache(async () => {
  const { userId } = await requireSession();
  return getListOverview(userId);
});

/** The number of open tasks by list id. Lists without any are left out. */
export const loadOpenCounts = cache(async () => {
  const { userId } = await requireSession();
  return getOpenTaskCounts(userId);
});
