"use client";

import { useMemo, useRef } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import type { DayRange } from "@/modules/tasks/domain/calendar";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import { useDates } from "../../dates/dates-provider";
import { useMedia, WIDE } from "../../shell/use-media";
import type { StoredTask } from "../../tasks/store/task-state";
import { DayColumn } from "./day-column";
import { DaySection, sizesOf } from "./day-section";
import { hoursOf, splitDay } from "./day-hours";
import type { TaskActions } from "../shared/day-rows";
import { daysIn, firstMinuteOf, hasOwnHours, sideHours } from "./columns";
import { useSlotFocus } from "./hour-slots";
import { gutter, HourLabels, useOpeningHour } from "./hours-parts";
import { weekSlots } from "../month/month-slots";

export type DaysActions = TaskActions & {
  /** The tasks of a day in their order. */
  tasksOn: (day: LocalDate) => StoredTask[];
  /** A new number scrolls the hours back to where they opened. */
  scrolls: number;
  onAdd: (dates: TaskDates) => void;
  /** Shows tasks for which there is no room: all of a day, or some of them. */
  onList: (day: LocalDate, tasks?: StoredTask[]) => void;
};

/**
 * The hours of several days side by side. All of them scroll together, below the heads and the all-day tasks, which stay.
 * Each day is one part of the page from top to bottom, so that a screen reader goes from day to day.
 */
export function DayColumns({
  range: { from, to },
  tasksOn,
  scrolls,
  onAdd,
  onList,
  onOpenDay,
  ...actions
}: DaysActions & { range: DayRange; onOpenDay: (day: LocalDate) => void }) {
  const { now, timeZone } = useDates();
  const isWide = useMedia(WIDE, true);
  // In a very low window, what stays would leave no room for the hours. Then it scrolls away with them.
  const isTall = useMedia("(min-height: 30rem)", true);
  const scroller = useRef<HTMLDivElement>(null);
  const days = useMemo(
    () => daysIn({ from, to }).map((day) => ({ day, hours: hoursOf(day, timeZone) })),
    [from, to, timeZone],
  );
  const columns = days.map(({ day, hours }) => {
    const tasks = tasksOn(day);
    return { day, hours, count: tasks.length, ...splitDay(tasks, day, timeZone) };
  });
  const allHours = days.map(({ hours }) => hours);
  const side = sideHours(allHours);
  const { root, focusOf } = useSlotFocus(allHours);

  const allDay = new Map(columns.map((column) => [column.day, column.allDay]));
  const { bars, hidden } = weekSlots([...allDay.keys()], (day) => allDay.get(day) ?? [], timeZone);
  const sizes = sizesOf(bars, hidden, isWide);
  const top = sizes.head + sizes.allDay;
  const first = firstMinuteOf(allHours, columns.map(({ timed }) => timed), now);
  useOpeningHour(scroller, isTall ? first : first + top, `${from} ${scrolls}`);

  return (
    <>
      {columns.every(({ count }) => count === 0) ? (
        <p className="border-b border-border-hairline px-4 py-3 text-center text-sm text-ink-secondary">
          No tasks scheduled for these days.
        </p>
      ) : null}
      <div
        ref={scroller}
        data-hours-scroller
        // What gets the focus must not be behind the part that stays.
        style={{ scrollPaddingTop: isTall ? top : 0 }}
        className="isolate min-h-0 flex-1 overflow-y-auto px-2 sm:px-6"
      >
        <div ref={root} className="flex pb-2">
          <div aria-hidden="true" className={gutter}>
            <div
              style={{ paddingTop: sizes.head }}
              className={`z-50 border-b border-border-hairline bg-surface-card ${isTall ? "sticky top-0" : "relative"}`}
            >
              <div style={{ height: sizes.allDay }}>
                <p style={{ height: sizes.row }} className="flex items-center justify-end pr-2">
                  All day
                </p>
              </div>
            </div>
            <div className="relative mt-2">
              <HourLabels hours={side} />
            </div>
          </div>
          {columns.map(({ day, hours, count, timed }, column) => (
            <DaySection
              key={day}
              {...actions}
              day={day}
              count={count}
              bars={bars.filter((bar) => bar.column === column)}
              hiddenCount={hidden[column] ?? 0}
              sizes={sizes}
              stays={isTall}
              // A bar over several days is above the days that it goes on to.
              layer={40 - column}
              onAdd={() => onAdd({ ...NO_DATES, dueDate: day })}
              onList={() => onList(day)}
              onOpenDay={() => onOpenDay(day)}
            >
              <DayColumn
                {...actions}
                day={day}
                hours={hours}
                tasks={timed}
                maxColumns={isWide && columns.length <= 3 ? 3 : 2}
                focus={focusOf(column)}
                isOneOfMany
                hasOwnHours={hasOwnHours(hours, side)}
                onAdd={(at) => onAdd({ ...NO_DATES, dueAt: at, timeZone })}
                onList={(tasks) => onList(day, tasks)}
              />
            </DaySection>
          ))}
        </div>
      </div>
    </>
  );
}
