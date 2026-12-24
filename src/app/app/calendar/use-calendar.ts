"use client";

import { useEffect, useState } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import type { DayRange } from "@/modules/tasks/domain/calendar";
import { currentMinute } from "../dates/clock";
import { fetchCalendar, fetchOverdue } from "../tasks/api";
import { receiveCalendar } from "../tasks/receive";
import { useTasks } from "../tasks/tasks-provider";

/**
 * Reads the tasks of these days, and with them what is overdue unless the days are all after today. It reads again when
 * the days change, when `today` or `version` does (the server refreshed the page), and on `again`. The tasks go to the task
 * store, where changes to them show at once, so this only says for which days that store has all of them.
 */
export function useCalendar({ from, to }: DayRange, today: LocalDate, version: string) {
  const { store } = useTasks();
  const [loaded, setLoaded] = useState<DayRange | null>(null);
  const [done, setDone] = useState<{ key: string; isRead: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = [from, to, today, version, attempt].join(" ");
  const hasOverdue = from <= today;

  useEffect(() => {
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
          setLoaded(range);
          setDone({ key, isRead: true });
        },
        () => {
          if (!signal.aborted) setDone({ key, isRead: false });
        },
      );
    return () => controller.abort();
  }, [store, from, to, hasOverdue, key]);

  const isLoaded = loaded !== null && loaded.from <= from && loaded.to >= to;
  const status = done?.key !== key ? "loading" : done.isRead ? "ready" : "failed";
  return {
    status: status as "loading" | "ready" | "failed",
    /** The days to show: those asked for or, until they are there, the ones from before. `null` until the first are there. */
    shown: isLoaded ? { from, to } : loaded,
    /** It has the beginning of what was asked for, and the rest is on its way or failed. */
    isExtending: !isLoaded && loaded?.from === from,
    again: () => setAttempt((count) => count + 1),
  };
}
