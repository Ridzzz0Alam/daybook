"use client";

import { useId } from "react";
import { isOverdue } from "@/modules/tasks/domain/calendar";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import { useDates } from "../../dates/dates-provider";
import { RepeatIcon } from "../../shell/icons";
import { insetFocusRing } from "../../shell/styles";
import { isOpenRow, rowKey } from "../../tasks/store/repeat-state";
import { barDates, taskOnDay } from "../calendar-text";
import type { TaskActions } from "../shared/day-rows";
import { taskLook } from "../shared/task-look";
import { AFTER_REM, type TimelineBar } from "./timeline";

/** The bars of one task. A title that does not fit into its bar goes on to the right of it. */
export function TimelineRow({
  bars,
  count,
  ...actions
}: Pick<TaskActions, "openId" | "onOpen"> & { bars: TimelineBar[]; count: number }) {
  return (
    <li className="relative h-11 lg:h-8">
      {bars.map((bar) => (
        <TaskBar key={rowKey(bar.task)} {...actions} bar={bar} count={count} />
      ))}
    </li>
  );
}

function TaskBar({
  bar: { task, days, column, span, room, isLast, startsBefore, endsAfter },
  count,
  openId,
  onOpen,
}: Pick<TaskActions, "openId" | "onOpen"> & { bar: TimelineBar; count: number }) {
  const id = useId();
  const context = useDates();
  const isLate = isOverdue(task, context);
  const { description } = taskOnDay(task, days.from, undefined, context);
  return (
    <div
      data-task={task.id}
      data-row={rowKey(task)}
      style={{ left: `${(column * 100) / count}%`, width: `${(span * 100) / count}%` }}
      className="absolute inset-y-0 px-0.5"
    >
      <button
        type="button"
        aria-label={`${task.title}, ${barDates(days, context)}`}
        aria-current={isOpenRow(task, openId) ? "true" : undefined}
        aria-describedby={`${id}-description`}
        title={task.title}
        onClick={() => onOpen(task)}
        className={`flex h-full w-full items-center rounded text-left text-xs hover:brightness-95 dark:hover:brightness-125 ${insetFocusRing}`}
      >
        <span
          className={`relative flex h-7 w-full items-center rounded lg:h-6 ${taskLook(task, isLate)} ${startsBefore ? "rounded-l-none" : ""} ${endsAfter ? "rounded-r-none pr-5" : ""} ${isOpenRow(task, openId) ? "ring-1 ring-focus-ring ring-inset" : ""}`}
        >
          {/* It stays in view while its bar does, if it fits into it. */}
          <span
            // The bar is as wide as its days, and this can be wider.
            style={{ maxWidth: endsAfter ? "100%" : `calc(${(room * 100) / span}% + ${isLast ? AFTER_REM - 1 : 0}rem)` }}
            className="sticky left-0 flex shrink-0 items-center gap-1 px-1.5 lg:left-40"
          >
            {startsBefore ? <span>←</span> : null}
            <span className={`truncate ${task.completedAt ? "line-through" : ""}`}>{task.title}</span>
            {isRepeating(task) ? <RepeatIcon className="size-3 shrink-0 text-ink-secondary" /> : null}
          </span>
          {endsAfter ? <span className="absolute right-1.5">→</span> : null}
        </span>
      </button>
      <span id={`${id}-description`} hidden>
        {description}
      </span>
    </div>
  );
}
