"use client";

import { type ReactNode, useId } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { formatDate } from "../dates/date-text";
import { useDates } from "../dates/dates-provider";
import { insetFocusRing } from "../shell/styles";
import { AddButton } from "./add-button";
import { continuesText, dayNumber, fullDate, taskCount } from "./calendar-text";
import type { TaskActions } from "./day-rows";
import { type Bar, ROWS } from "./month-slots";
import { TaskBar } from "./month-week";

/** Heights in pixels, the same for all days: of the head, of one row of all-day tasks, and of all rows together. */
type Sizes = { head: number; row: number; allDay: number };

/** There is always one row, to add a task in. */
export function sizesOf(bars: Bar[], hidden: number[], isWide: boolean): Sizes {
  const rows = hidden.some((count) => count > 0) ? ROWS : Math.max(1, ...bars.map(({ row }) => row + 1));
  const row = isWide ? 24 : 44;
  return { head: isWide ? 32 : 48, row, allDay: rows * row + 4 };
}

/** One of several days: its head and its all-day tasks, which stay in place, and below them its hours, the `children`. */
export function DaySection({
  day,
  count,
  bars,
  hiddenCount,
  sizes,
  layer,
  onAdd,
  onList,
  onOpenDay,
  children,
  ...actions
}: TaskActions & {
  day: LocalDate;
  /** How many tasks the day has. */
  count: number;
  /** The all-day tasks that begin here, or go on here from days that are not shown. */
  bars: Bar[];
  hiddenCount: number;
  sizes: Sizes;
  layer: number;
  onAdd: () => void;
  onList: () => void;
  onOpenDay: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const context = useDates();
  const date = fullDate(day, context);
  const isToday = day === context.today;
  return (
    <section aria-labelledby={id} className="min-w-0 flex-1">
      <div
        style={{ zIndex: layer }}
        className="group/day relative border-b border-l border-border-hairline bg-surface-card [@media(min-height:30rem)]:sticky [@media(min-height:30rem)]:top-0"
      >
        <div style={{ height: sizes.head }} className="flex items-center">
          <h2 id={id} className="min-w-0 flex-1 self-stretch text-xs font-medium">
            <button
              type="button"
              aria-label={`${date}, ${taskCount(count)}`}
              aria-current={isToday ? "date" : undefined}
              onClick={onOpenDay}
              className={`flex h-full w-full items-center rounded-lg px-0.5 hover:bg-surface-hover ${insetFocusRing}`}
            >
              <span
                className={`flex min-w-0 gap-x-1 rounded-md px-1 py-0.5 tabular-nums max-lg:flex-col max-lg:items-center ${isToday ? "font-semibold ring-1 ring-date-today-ink ring-inset" : ""}`}
              >
                <span className="truncate">{formatDate(day, context.locale, { weekday: "short" })}</span>
                <span>{dayNumber(day, false, context)}</span>
              </span>
            </button>
          </h2>
          <AddButton
            label={`Add task on ${date}`}
            className="size-11 group-hover/day:opacity-100 focus-visible:opacity-100 lg:size-6 lg:pointer-fine:opacity-0"
            onClick={onAdd}
          />
        </div>
        <div
          style={{ height: sizes.allDay }}
          className="relative"
          // For a pointer, the empty space is as good as the button.
          onClick={(event) => {
            if (event.target === event.currentTarget) onAdd();
          }}
        >
          {bars.length > 0 ? (
            <ul role="list" aria-label="All-day tasks">
              {bars.map((bar) => (
                <li key={bar.task.id}>
                  <TaskBar
                    {...actions}
                    bar={bar}
                    day={day}
                    top={`${bar.row * sizes.row + 1}px`}
                    height="h-11 lg:h-6"
                    tabIndex={0}
                    continues={continuesText(bar.task, day, context)}
                  />
                </li>
              ))}
            </ul>
          ) : null}
          {hiddenCount > 0 ? (
            <button
              type="button"
              aria-label={`Show ${hiddenCount} more ${hiddenCount === 1 ? "task" : "tasks"} on ${date}`}
              onClick={onList}
              style={{ top: (ROWS - 1) * sizes.row + 1 }}
              className={`absolute left-0.5 z-10 h-11 rounded px-1.5 text-xs text-ink-secondary hover:bg-surface-active hover:text-ink-primary lg:h-6 ${insetFocusRing}`}
            >
              +{hiddenCount} more
            </button>
          ) : null}
        </div>
      </div>
      <div className="mt-2">{children}</div>
    </section>
  );
}
