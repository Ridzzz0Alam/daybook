import { cache } from "react";
import { requireSession } from "@/modules/auth/service/session";
import { getListOverview } from "@/modules/lists/service/lists";

/** The signed-in user's Inbox, folders and lists. The sidebar and the page both need them; one request reads them once. */
export const loadLists = cache(async () => {
  const { userId } = await requireSession();
  return getListOverview(userId);
});
