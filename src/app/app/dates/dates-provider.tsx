"use client";

import { createContext, type ReactNode, use, useSyncExternalStore } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { todayIn } from "@/lib/dates/zoned";
import { currentMinute, subscribeToMinutes } from "./clock";
import type { DateContext } from "./date-text";

const DatesContext = createContext<Promise<DateContext> | DateContext | null>(null);

/** Gives the pages what `loadDates` found. It is a promise, so the frame around the pages need not wait for it. On the device it is known at once. */
export function DatesProvider({ start, children }: { start: Promise<DateContext> | DateContext; children: ReactNode }) {
  return <DatesContext value={start}>{children}</DatesContext>;
}

/**
 * "Now" and "today" in the user's zone, which go on by themselves. The HTML from the server and the browser's first
 * render use the time of the server, so that they are the same; after that the browser's clock counts. Suspends until
 * the settings are there, as every page does already.
 */
export function useDates(): DateContext & { today: LocalDate } {
  const start = use(DatesContext);
  if (!start) throw new Error("useDates needs a DatesProvider around it");
  const context = "then" in start ? use(start) : start;
  const now = new Date(useSyncExternalStore(subscribeToMinutes, currentMinute, () => context.now.getTime()));
  return { ...context, now, today: todayIn(now, context.timeZone) };
}
