import { cache } from "react";
import { requireSession } from "@/modules/auth/service/session";
import { getSettings } from "@/modules/settings/service/settings";

/** The settings of the signed-in user. The frame, the dates and the settings page need them; one request reads them once. */
export const loadSettings = cache(async () => {
  const { userId } = await requireSession();
  return getSettings(userId);
});
