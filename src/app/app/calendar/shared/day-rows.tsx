"use client";

import type { LocalDate } from "@/lib/dates/local-date";
import { useDates } from "../../dates/dates-provider";
import { isOpenRow, rowKey } from "../../tasks/store/repeat-state";
import { type RowActions, TaskRowContent, taskRow } from "../../tasks/rows/task-row";
import type { StoredTask } from "../../tasks/store/task-state";
import { useDrag } from "../drag/drag-context";
import { dayHeading, taskOnDay } from "../calendar-text";

/** What the parts of the calendar need to show tasks and to change them. */
export type TaskActions = Pick<RowActions, "tags" | "openId" | "actionsFor" | "onOpen" | "onToggle"> & {
  listNameOf: (task: StoredTask) => string | undefined;
};

export function TaskRowList({
  tasks,
  label,
  className = "",
  lookOf,
  ...actions
}: RowActions & { tasks: StoredTask[]; label?: string; className?: string; lookOf?: (task: StoredTask) => string }) {
  return (
    <ul role="list" aria-label={label} className={className}>
      {tasks.map((task) => (
        <li
          key={rowKey(task)}
          data-task={task.id}
          data-row={rowKey(task)}
          className={`h-12 ${taskRow} ${isOpenRow(task, actions.openId) ? "bg-surface-active" : "hover:bg-surface-hover"} ${lookOf?.(task) ?? ""}`}
        >
          <TaskRowContent {...actions} task={task} />
        </li>
      ))}
    </ul>
  );
}

/** Tasks as rows of one day, each with its time on that day. */
export function DayRows({
  day,
  ...props
}: TaskActions & { day: LocalDate; tasks: StoredTask[]; label?: string; className?: string }) {
  const context = useDates();
  const { lookOf } = useDrag();
  const onDay = (task: StoredTask) => taskOnDay(task, day, props.listNameOf(task), context);
  return (
    <TaskRowList
      {...props}
      lookOf={lookOf}
      timeOf={(task) => {
        const { time, isLate } = onDay(task);
        return isLate ? <span className="font-medium text-danger-ink">{time}</span> : time;
      }}
      descriptionOf={(task) => onDay(task).description}
    />
  );
}

/** The text of a day's heading, with the number of its tasks. A screen reader hears the date in full. */
export function DayHeadingText({ day, count }: { day: LocalDate; count: number | null }) {
  const { text, spoken } = dayHeading(day, count, useDates());
  return (
    <>
      <span className="sr-only normal-case">{spoken}</span>
      <span aria-hidden="true">
        {text} {count === null ? null : <span className="font-normal text-ink-secondary">({count})</span>}
      </span>
    </>
  );
}
