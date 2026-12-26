"use client";

import { useEffect, useState } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import type { DayRange } from "@/modules/tasks/domain/calendar";
import { currentMinute } from "../dates/clock";
import { fetchCalendar, fetchOverdue } from "../tasks/store/api";
import { receiveCalendar } from "../tasks/store/receive";
import { useCopy, useTasks } from "../tasks/store/tasks-provider";
import type { CalendarViewName } from "./address";

/**
 * Reads the tasks of these days, and with them what is overdue unless the days are all after today. It reads again when
 * the days change, when `today` or `version` does (the server refreshed the page), and on `again`. The tasks go to the task
 * store, where changes to them show at once, so this only says for which days that store has all of them. `view` is the one
 * that shows the days. The copy on the device has all days, so with that there is nothing to read.
 */
export function useCalendar({ from, to }: DayRange, view: CalendarViewName, today: LocalDate, version: string) {
  const { store } = useTasks();
  const hasCopy = useCopy() !== null;
  const [loaded, setLoaded] = useState<{ range: DayRange; view: CalendarViewName } | null>(null);
  const [done, setDone] = useState<{ key: string; isRead: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = [view, from, to, today, version, attempt].join(" ");
  const hasOverdue = from <= today;

  useEffect(() => {
    if (hasCopy) return;
    const controller = new AbortController();
    const { signal } = controller;
    const range = { from, to };
    store
      .read(
        async () => {
          const now = new Date(currentMinute());
          const [inRange, overdue] = await Promise.all([
            fetchCalendar(range, signal),
            hasOverdue ? fetchOverdue(now, signal) : null,
          ]);
          return { range, inRange, overdue: overdue && { ...overdue, now } };
        },
        (state, answer) => (signal.aborted ? state : receiveCalendar(state, answer)),
      )
      .then(
        () => {
          if (signal.aborted) return;
          setLoaded({ range, view });
          setDone({ key, isRead: true });
        },
        () => {
          if (!signal.aborted) setDone({ key, isRead: false });
        },
      );
    return () => controller.abort();
  }, [store, from, to, view, hasOverdue, key, hasCopy]);

  const again = () => setAttempt((count) => count + 1);
  if (hasCopy) return { status: "ready" as const, isLoaded: true, loaded: { range: { from, to }, view }, again };

  const isLoaded = loaded !== null && loaded.range.from <= from && loaded.range.to >= to;
  const status = done?.key !== key ? "loading" : done.isRead ? "ready" : "failed";
  return {
    status: status as "loading" | "ready" | "failed",
    /** Whether the store has every task of these days. */
    isLoaded,
    /** The days that were read last, and the view that asked for them. */
    loaded,
    again,
  };
}
