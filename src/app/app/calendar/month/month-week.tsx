"use client";

import { type ComponentProps, useId } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import { timeText } from "../../dates/date-text";
import { useDates } from "../../dates/dates-provider";
import { isSameMonth } from "../../dates/month";
import { RepeatIcon } from "../../shell/icons";
import { insetFocusRing } from "../../shell/styles";
import { isOpenRow, rowKey } from "../../tasks/store/repeat-state";
import type { StoredTask } from "../../tasks/store/task-state";
import { AddButton } from "../shared/add-button";
import { dayNumber, fullDate, taskOnDay } from "../calendar-text";
import type { TaskActions } from "../shared/day-rows";
import { type Bar, ROWS, weekSlots } from "./month-slots";
import { draggable, useDrag } from "../drag/drag-context";
import { taskLook } from "../shared/task-look";

/** The rows of tasks are 1.5rem high, below the number of the day. */
const rowTop = (row: number) => `${1.75 + row * 1.5}rem`;

/** A week with the titles of its tasks. All of its buttons but the one of the active day are left out by Tab. */
export function MonthWeek({
  week,
  month,
  tasksOn,
  buttonProps,
  onList,
  onAdd,
  ...actions
}: TaskActions & {
  week: (LocalDate | null)[];
  /** Any day of the month that is shown. */
  month: LocalDate;
  tasksOn: (day: LocalDate) => StoredTask[];
  buttonProps: (day: LocalDate) => ComponentProps<"button">;
  onList: (day: LocalDate) => void;
  onAdd: (day: LocalDate) => void;
}) {
  const context = useDates();
  const { isTarget } = useDrag();
  const { bars, hidden } = weekSlots(week, tasksOn, context.timeZone);
  return (
    <tr>
      {week.map((day, column) => {
        const isOutside = !day || !isSameMonth(day, month);
        const hiddenCount = hidden[column] ?? 0;
        return (
          <td
            key={column}
            data-drop={day ? "day" : undefined}
            data-day={day ?? undefined}
            className={`group/day relative h-26 border-b border-border-hairline p-0 align-top not-last:border-r ${isOutside ? "text-ink-secondary" : ""} ${day && isTarget("day", day) ? "bg-surface-active" : isOutside ? "bg-surface-canvas" : ""}`}
          >
            {day ? (
              <>
                <DayButton {...buttonProps(day)} day={day} isActive={day === month} isOutside={isOutside} />
                <AddButton
                  label={`Add task on ${fullDate(day, context)}`}
                  tabIndex={-1}
                  className="absolute top-0.5 right-0.5 z-10 size-6 opacity-0 group-hover/day:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
                  onClick={() => onAdd(day)}
                />
                {bars
                  .filter((bar) => bar.column === column)
                  .map((bar) => (
                    <TaskBar key={rowKey(bar.task)} {...actions} bar={bar} day={day} />
                  ))}
                {hiddenCount > 0 ? (
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label={`Show ${hiddenCount} more ${hiddenCount === 1 ? "task" : "tasks"} on ${fullDate(day, context)}`}
                    data-more={day}
                    onClick={() => onList(day)}
                    style={{ top: rowTop(ROWS - 1) }}
                    className={`absolute left-0.5 z-10 h-6 rounded px-1.5 text-xs text-ink-secondary hover:bg-surface-active hover:text-ink-primary ${insetFocusRing}`}
                  >
                    +{hiddenCount} more
                  </button>
                ) : null}
              </>
            ) : null}
          </td>
        );
      })}
    </tr>
  );
}

/** The number of the day. A click anywhere in the cell that hits nothing else is for it too. */
function DayButton({
  day,
  isActive,
  isOutside,
  ...button
}: ComponentProps<"button"> & { day: LocalDate; isActive: boolean; isOutside: boolean }) {
  const context = useDates();
  const look = isActive
    ? "bg-accent-primary text-accent-primary-ink"
    : day === context.today
      ? "font-semibold ring-1 ring-date-today-ink ring-inset"
      : "";
  return (
    <button
      {...button}
      className="p-0.5 text-xs font-medium tabular-nums outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-focus-ring"
    >
      <span className={`flex h-6 min-w-6 items-center justify-center rounded-md px-1 ${look}`}>
        {dayNumber(day, isOutside, context)}
      </span>
    </button>
  );
}

/** A task over one or more days. In a month, the keys go by day, so Tab leaves it out. */
export function TaskBar({
  bar: { task, row, span, startsBefore, endsAfter },
  day,
  top = rowTop(row),
  height = "h-6",
  tabIndex = -1,
  continues,
  listNameOf,
  openId,
  onOpen,
}: TaskActions & {
  bar: Bar;
  day: LocalDate;
  top?: string;
  height?: string;
  tabIndex?: number;
  /** Said after everything else. */
  continues?: string | null;
}) {
  const id = useId();
  const context = useDates();
  const { lookOf } = useDrag();
  const { isLate, description } = taskOnDay(task, day, listNameOf(task), context);
  const begin = task.startAt ?? task.dueAt;
  const time = begin && !startsBefore ? timeText(begin, context) : null;
  return (
    <div
      data-task={task.id}
      data-row={rowKey(task)}
      style={{ top, width: `calc(${span * 100}% - 0.25rem)` }}
      className={`absolute left-0.5 z-10 pb-0.5 ${draggable} ${lookOf(task)} ${height}`}
    >
      <button
        type="button"
        tabIndex={tabIndex}
        aria-current={isOpenRow(task, openId) ? "true" : undefined}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        title={task.title}
        onClick={() => onOpen(task)}
        className={`flex h-full w-full items-center gap-1 rounded px-1.5 text-left text-xs hover:brightness-95 dark:hover:brightness-125 ${insetFocusRing} ${taskLook(task, isLate)} ${startsBefore ? "rounded-l-none" : ""} ${endsAfter ? "rounded-r-none" : ""}`}
      >
        <span className="min-w-0 truncate">
          {isLate ? (
            <span className="font-medium">Overdue · </span>
          ) : time ? (
            <span className="text-ink-secondary tabular-nums">{time} </span>
          ) : null}
          <span id={`${id}-title`} className={task.completedAt ? "line-through" : ""}>
            {task.title}
          </span>
        </span>
        {isRepeating(task) ? <RepeatIcon className="size-3 text-ink-secondary" /> : null}
      </button>
      <span id={`${id}-description`} hidden>
        {[description, continues].filter(Boolean).join(", ")}
      </span>
    </div>
  );
}
