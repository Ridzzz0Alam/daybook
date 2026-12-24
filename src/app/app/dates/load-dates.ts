import { headers } from "next/headers";
import { requireSession } from "@/modules/auth/service/session";
import { getSettings } from "@/modules/settings/service/settings";
import { type DateContext, preferredLocale } from "./date-text";

/** What the texts of dates depend on, for this request. */
export async function loadDates(): Promise<DateContext> {
  const { userId } = await requireSession();
  const [{ timeZone, weekStart }, requestHeaders] = await Promise.all([getSettings(userId), headers()]);
  return { now: new Date(), timeZone, weekStart, locale: preferredLocale(requestHeaders.get("accept-language")) };
}
