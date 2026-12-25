"use client";

import { type ReactNode, useId } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { formatDate } from "../../dates/date-text";
import { useDates } from "../../dates/dates-provider";
import { insetFocusRing } from "../../shell/styles";
import { rowKey } from "../../tasks/store/repeat-state";
import { AddButton } from "../shared/add-button";
import { continuesText, dayNumber, fullDate, taskCount } from "../calendar-text";
import type { TaskActions } from "../shared/day-rows";
import { useDrag } from "../drag/drag-context";
import { type Bar, ROWS } from "../month/month-slots";
import { TaskBar } from "../month/month-week";

/** Heights in pixels, the same for all days: of the head, of one row of all-day tasks, and of all rows together. */
type Sizes = { head: number; row: number; allDay: number };

/** There is always one row, to add a task in. */
export function sizesOf(bars: Bar[], hidden: number[], isWide: boolean): Sizes {
  const rows = hidden.some((count) => count > 0) ? ROWS : Math.max(1, ...bars.map(({ row }) => row + 1));
  const row = isWide ? 24 : 44;
  return { head: isWide ? 32 : 48, row, allDay: rows * row + 4 };
}

/** One of several days: its head and its all-day tasks, and below them its hours, the `children`. */
export function DaySection({
  day,
  count,
  bars,
  hiddenCount,
  sizes,
  stays,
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
  /** Whether the head and the all-day tasks stay in place while the hours scroll. */
  stays: boolean;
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
  const { isTarget } = useDrag();
  return (
    <section aria-labelledby={id} className="min-w-0 flex-1">
      <div
        data-drop="all-day"
        data-day={day}
        style={{ zIndex: layer }}
        className={`group/day border-b border-l border-border-hairline ${isTarget("all-day", day) ? "bg-surface-active" : "bg-surface-card"} ${stays ? "sticky top-0" : "relative"}`}
      >
        <div style={{ height: sizes.head }} className="relative flex items-center">
          <h2 id={id} className="min-w-0 flex-1 self-stretch text-xs font-medium">
            <button
              type="button"
              aria-label={`${date}, ${taskCount(count)}`}
              aria-current={isToday ? "date" : undefined}
              onClick={onOpenDay}
              className={`flex h-full w-full items-center rounded-lg px-0.5 hover:bg-surface-hover ${insetFocusRing}`}
            >
              <span
                className={`flex gap-x-1 rounded-md px-1 py-0.5 tabular-nums max-lg:flex-col max-lg:items-center lg:flex-wrap lg:leading-3.5 ${isToday ? "font-semibold ring-1 ring-date-today-ink ring-inset" : ""}`}
              >
                <span>{formatDate(day, context.locale, { weekday: "short" })}</span>
                <span>{dayNumber(day, false, context)}</span>
              </span>
            </button>
          </h2>
          <AddButton
            label={`Add task on ${date}`}
            className="size-11 bg-surface-card group-hover/day:opacity-100 focus-visible:opacity-100 lg:absolute lg:right-0.5 lg:size-6 lg:pointer-fine:opacity-0"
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
                <li key={rowKey(bar.task)}>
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
              data-more={day}
              onClick={onList}
              style={{ top: (ROWS - 1) * sizes.row + 1 }}
              className={`absolute left-0.5 z-10 h-11 rounded px-1.5 text-xs whitespace-nowrap text-ink-secondary hover:bg-surface-active hover:text-ink-primary lg:h-6 ${insetFocusRing}`}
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
