"use client";

import { type KeyboardEvent, useRef } from "react";
import { flushSync } from "react-dom";
import type { LocalDate } from "@/lib/dates/local-date";
import { formatDate } from "../../dates/date-text";
import { useDates } from "../../dates/dates-provider";
import { shorten } from "../../dates/month-table";
import { useAnnounce } from "../../shell/app-shell";
import type { StoredTask } from "../../tasks/store/task-state";
import { fullDate, taskCount } from "../calendar-text";
import { useDrag } from "../drag/drag-context";
import { CountedDay } from "../month/month-view";

/** The days of a week to choose one from, each with the number of its tasks. They are one stop for Tab. */
export function WeekDays({
  days,
  chosen,
  tasksOn,
  onWalk,
}: {
  days: LocalDate[];
  chosen: LocalDate;
  tasksOn: (day: LocalDate) => StoredTask[];
  onWalk: (day: LocalDate) => void;
}) {
  const context = useDates();
  const announce = useAnnounce();
  const { isTarget } = useDrag();
  const chosenRef = useRef<HTMLButtonElement>(null);
  const labelOf = (day: LocalDate) => `${fullDate(day, context)}, ${taskCount(tasksOn(day).length)}`;

  function handleKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const index = days.indexOf(chosen);
    const last = days.length - 1;
    const target = { ArrowLeft: Math.max(index - 1, 0), ArrowRight: Math.min(index + 1, last), Home: 0, End: last }[event.key];
    const day = target === undefined ? undefined : days[target];
    if (!day) return;
    event.preventDefault();
    if (day !== chosen) flushSync(() => onWalk(day));
    chosenRef.current?.focus();
  }

  return (
    <div
      role="group"
      aria-label="Days of the week"
      onKeyDown={handleKeyDown}
      className="grid shrink-0 grid-cols-7 border-b border-border-hairline px-2 pt-1 pb-2 sm:px-6"
    >
      {days.map((day) => (
        <div key={day} className="min-w-0">
          <p aria-hidden="true" className="h-5 text-center text-xs text-ink-secondary">
            {shorten(formatDate(day, context.locale, { weekday: "short" }))}
          </p>
          <CountedDay
            ref={day === chosen ? chosenRef : undefined}
            type="button"
            data-drop="day"
            data-day={day}
            isTarget={isTarget("day", day)}
            tabIndex={day === chosen ? 0 : -1}
            aria-label={labelOf(day)}
            aria-current={day === context.today ? "date" : undefined}
            onClick={() => {
              if (day !== chosen) onWalk(day);
              announce(`Selected ${labelOf(day)}.`);
            }}
            day={day}
            tasks={tasksOn(day)}
            isChosen={day === chosen}
            isOutside={false}
          />
        </div>
      ))}
    </div>
  );
}
