"use client";

import { type CSSProperties, useId } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { daysOf } from "@/modules/tasks/domain/calendar";
import { useDates } from "../dates/dates-provider";
import { ActionMenu } from "../shell/action-menu";
import { insetFocusRing } from "../shell/styles";
import { CompleteCheckbox, pill } from "../tasks/task-parts";
import type { StoredTask } from "../tasks/task-state";
import { taskOnDay } from "./calendar-text";
import type { TaskActions } from "./day-rows";
import { taskLook } from "./task-look";

/**
 * A task in the hours of a day. It goes by its own width: in a narrow column the time is below the title, and the menu and
 * the list are left out. The task detail has both. The least height has room for two lines.
 */
export function TaskBlock({
  task,
  day,
  style,
  listNameOf,
  openId,
  actionsFor,
  onOpen,
  onToggle,
}: TaskActions & { task: StoredTask; day: LocalDate; style: CSSProperties }) {
  const id = useId();
  const listName = listNameOf(task);
  const context = useDates();
  const { time, isLate, description } = taskOnDay(task, day, listName, context);
  const isPoint = !task.startAt || task.startAt.getTime() === task.dueAt?.getTime();
  const days = daysOf(task, context.timeZone);
  // Over midnight, the block is cut off where the day is.
  const shape = `${days && days.from < day ? "rounded-t-none" : ""} ${days && days.to > day ? "rounded-b-none" : ""}`;
  return (
    <li
      data-task={task.id}
      style={style}
      className={`@container/block absolute z-10 flex items-start overflow-hidden rounded-lg text-xs ${taskLook(task, isLate)} ${shape} ${task.id === openId ? "ring-1 ring-focus-ring ring-inset" : ""}`}
    >
      {/* Below 5rem there is only room for the title and the time. */}
      <span className="hidden @[5rem]/block:block lg:-my-1">
        <CompleteCheckbox task={task} onChange={(completed) => onToggle(task, completed)} />
      </span>
      <button
        type="button"
        aria-current={task.id === openId ? "true" : undefined}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        onClick={() => onOpen(task)}
        className={`flex min-h-0 min-w-0 flex-1 flex-col self-stretch rounded-lg py-0.5 pl-1 text-left @[5rem]/block:pl-0 leading-4 max-lg:py-1.5 @xs/block:flex-row @xs/block:gap-2 @xs/block:py-2.5 ${insetFocusRing}`}
      >
        <span id={`${id}-title`} className={`truncate font-medium ${task.completedAt ? "line-through" : ""}`}>
          {task.title}
        </span>
        <span
          className={`truncate tabular-nums @xs/block:-order-1 @xs/block:shrink-0 ${isLate ? "font-medium" : "text-ink-secondary"}`}
        >
          {isPoint ? <span className="mr-1 inline-block size-1.5 rounded-full bg-current align-middle" /> : null}
          {time}
        </span>
      </button>
      <span id={`${id}-description`} hidden>
        {description}
      </span>
      {listName ? (
        <span
          aria-hidden="true"
          className={`mt-2 hidden max-w-32 truncate border border-border-hairline @sm/block:block ${pill} text-ink-secondary`}
        >
          {listName}
        </span>
      ) : null}
      <span className="hidden @[8.75rem]/block:block lg:-my-0.5">
        <ActionMenu id={`${id}-actions`} label={`Actions for ${task.title}`} actions={actionsFor(task)} />
      </span>
    </li>
  );
}
