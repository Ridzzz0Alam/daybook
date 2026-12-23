import { cache } from "react";
import { requireSession } from "@/modules/auth/service/session";
import { getTags } from "@/modules/tags/service/tags";

/** The signed-in user's tags by name. The sidebar and the page both need them; one request reads them once. */
export const loadTags = cache(async () => {
  const { userId } = await requireSession();
  return getTags(userId);
});
