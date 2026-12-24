import { headers } from "next/headers";
import { loadSettings } from "../settings/load-settings";
import { type DateContext, preferredLocale } from "./date-text";

/** What the texts of dates depend on, for this request. */
export async function loadDates(): Promise<DateContext> {
  const [{ timeZone, weekStart }, requestHeaders] = await Promise.all([loadSettings(), headers()]);
  return { now: new Date(), timeZone, weekStart, locale: preferredLocale(requestHeaders.get("accept-language")) };
}
