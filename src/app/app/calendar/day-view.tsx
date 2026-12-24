"use client";

import { type RefObject, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import { useDates } from "../dates/dates-provider";
import { focusRing } from "../shell/styles";
import type { StoredTask } from "../tasks/task-state";
import { AddButton } from "./add-button";
import { fullDate, hourText, taskCount } from "./calendar-text";
import { DayColumn } from "./day-column";
import { firstMinute, hoursOf, splitDay } from "./day-hours";
import { DayRows, type TaskActions } from "./day-rows";

const gutter = "w-14 shrink-0 text-xs text-ink-secondary sm:w-16";

/** One day: what takes all of it on top, and below that its hours, which scroll. */
export function DayView({
  day,
  tasks,
  scrolls,
  onAdd,
  onList,
  ...actions
}: TaskActions & {
  day: LocalDate;
  /** In the order of the day. */
  tasks: StoredTask[];
  /** A new number scrolls the hours back to where they opened. */
  scrolls: number;
  onAdd: (dates: TaskDates) => void;
  /** Shows tasks for which the hours have no room. */
  onList: (tasks: StoredTask[]) => void;
}) {
  const context = useDates();
  const { now, timeZone } = context;
  const scroller = useRef<HTMLDivElement>(null);
  const hours = useMemo(() => hoursOf(day, timeZone), [day, timeZone]);
  const { allDay, timed } = splitDay(tasks, day, timeZone);
  useOpeningHour(scroller, firstMinute(hours, now, timed), `${day} ${scrolls}`);

  return (
    <>
      <h2 className="sr-only">
        {fullDate(day, context)}, {taskCount(tasks.length)}
      </h2>
      <AllDay
        {...actions}
        day={day}
        tasks={allDay}
        onAdd={() => onAdd({ ...NO_DATES, dueDate: day })}
      />
      {tasks.length === 0 ? (
        <p className="border-b border-border-hairline px-4 py-3 text-center text-sm text-ink-secondary">
          No tasks scheduled for this day.
        </p>
      ) : null}
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-2 sm:px-6">
        <div className="flex py-2">
          {/* Each button for an hour says its time. */}
          <div aria-hidden="true" className={`relative ${gutter}`}>
            {hours.hours.map((hour) => (
              <p key={hour.top} style={{ top: hour.top }} className="absolute right-2 left-0 -translate-y-1/2 text-right tabular-nums">
                {hourText(hour, context)}
              </p>
            ))}
          </div>
          <DayColumn
            {...actions}
            day={day}
            hours={hours}
            tasks={timed}
            onAdd={(at) => onAdd({ ...NO_DATES, dueAt: at, timeZone })}
            onList={onList}
          />
        </div>
      </div>
    </>
  );
}

/** Scrolls to `minute` when the hours open, and whenever `key` changes. */
function useOpeningHour(scroller: RefObject<HTMLDivElement | null>, minute: number, key: string) {
  const open = useEffectEvent(() => {
    // Newer browsers answer with a promise, which an effect must not return.
    scroller.current?.scrollTo({ top: minute, behavior: "instant" });
  });
  useEffect(() => open(), [key]);
}

/** The most rows that are there at first. */
const ALL_DAY_ROWS = 3;

function AllDay({
  day,
  tasks,
  onAdd,
  ...actions
}: TaskActions & { day: LocalDate; tasks: StoredTask[]; onAdd: () => void }) {
  const [isOpen, setOpen] = useState(false);
  const context = useDates();
  const hasMore = tasks.length > ALL_DAY_ROWS;
  const shown = hasMore && !isOpen ? tasks.slice(0, ALL_DAY_ROWS - 1) : tasks;
  return (
    <div className="flex max-h-[45%] shrink-0 items-start overflow-y-auto border-b border-border-hairline px-2 sm:px-6">
      <p className={`flex min-h-11 items-center justify-end pr-2 text-right ${gutter}`}>All day</p>
      <div
        className="min-h-11 min-w-0 flex-1 self-stretch"
        // For a pointer, the empty space is as good as the button.
        onClick={(event) => {
          if (event.target === event.currentTarget) onAdd();
        }}
      >
        {tasks.length > 0 ? <DayRows {...actions} label="All-day tasks" day={day} tasks={shown} /> : null}
        {hasMore ? (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setOpen(!isOpen)}
            className={`h-11 rounded-lg px-3 text-xs font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink-primary lg:h-9 ${focusRing}`}
          >
            {isOpen ? "Show fewer" : `+${tasks.length - shown.length} more`}
          </button>
        ) : null}
      </div>
      <AddButton label={`Add all-day task on ${fullDate(day, context)}`} className="size-11" onClick={onAdd} />
    </div>
  );
}
