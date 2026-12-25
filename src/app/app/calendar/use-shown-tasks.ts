"use client";

import { useMemo } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import type { ListOverview } from "@/modules/lists/domain/lists";
import { type DayRange, tasksByDay } from "@/modules/tasks/domain/calendar";
import { useDates } from "../dates/dates-provider";
import type { StoredTask } from "../tasks/store/task-state";
import type { CalendarViewName } from "./address";
import { type Agenda, agendaOf } from "./agenda/agenda";
import { type Held, withHeld } from "./drag/use-drop";
import { withLaterOccurrences } from "./shared/later-rows";
import { type TimelineGroup, timelineOf } from "./timeline/timeline";

type Shown = Agenda & {
  /** Only for the timeline. */
  groups: TimelineGroup[];
  byDay: Map<LocalDate, StoredTask[]>;
  /** Each task once, from top to bottom. */
  rows: StoredTask[];
};

const NOTHING: Agenda = { overdue: [], days: [] };

/** Picks the tasks that a view shows on these days from all that the browser knows. */
export function useShownTasks(
  known: ReadonlyMap<string, StoredTask>,
  view: CalendarViewName,
  shown: DayRange | null,
  { held, overview }: { held: Held | null; overview: ListOverview },
): Shown {
  const { now, today, timeZone } = useDates();
  const minute = now.getTime();
  const { from, to } = shown ?? {};
  return useMemo(() => {
    const range = from && to ? { from, to } : null;
    const tasks = range ? withHeld(withLaterOccurrences(known.values(), range, { today, timeZone }), held) : [];
    if (range && view === "timeline") {
      const groups = timelineOf(tasks, range, overview, timeZone);
      const rows = groups.flatMap((group) => group.tasks.flatMap((task) => task.rows.flat().map((bar) => bar.task)));
      return { ...NOTHING, groups, byDay: new Map(), rows };
    }
    const agenda = !range
      ? NOTHING
      : view === "agenda"
        ? agendaOf(tasks, range, { now: new Date(minute), today, timeZone })
        : { overdue: [], days: tasksByDay(tasks, range, timeZone) };
    return {
      ...agenda,
      groups: [],
      byDay: new Map(agenda.days.map(({ day, tasks: onDay }) => [day, onDay])),
      rows: [...new Set([...agenda.overdue, ...agenda.days.flatMap((day) => day.tasks)])],
    };
  }, [known, held, overview, from, to, view, minute, today, timeZone]);
}
