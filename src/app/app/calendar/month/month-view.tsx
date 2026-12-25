"use client";

import { type ComponentProps, useId, useRef } from "react";
import { flushSync } from "react-dom";
import type { LocalDate } from "@/lib/dates/local-date";
import { isOverdue } from "@/modules/tasks/domain/calendar";
import { useDates } from "../../dates/dates-provider";
import { fullWeeksOf, isSameMonth } from "../../dates/month";
import { MonthTable } from "../../dates/month-table";
import { useAnnounce } from "../../shell/app-shell";
import { focusRing, secondaryButton } from "../../shell/styles";
import { ROOMY, useMedia } from "../../shell/use-media";
import type { StoredTask } from "../../tasks/store/task-state";
import { AddButton } from "../shared/add-button";
import { dayNumber, fullDate, taskCount } from "../calendar-text";
import { DayHeadingText, DayRows, type TaskActions } from "../shared/day-rows";
import { MonthWeek } from "./month-week";

/**
 * The weeks of a month. On wide screens they have the titles of the tasks, and a day opens in a dialog. On others each day
 * has the number of its tasks, and those of the chosen day are below. The grid is one stop for Tab.
 */
export function MonthView({
  day: active,
  titleId,
  tasksOn,
  isKnown,
  isWide,
  onWalk,
  onList,
  onAdd,
  onOpenDay,
  ...actions
}: TaskActions & {
  /** The chosen day, which the keys move. */
  day: LocalDate;
  /** What names the month. */
  titleId: string;
  tasksOn: (day: LocalDate) => StoredTask[];
  /** False while tasks of these days may still be missing. */
  isKnown: boolean;
  isWide: boolean;
  onWalk: (day: LocalDate) => void;
  /** Shows all tasks of a day. */
  onList: (day: LocalDate) => void;
  onAdd: (day: LocalDate) => void;
  onOpenDay: (day: LocalDate) => void;
}) {
  const context = useDates();
  const announce = useAnnounce();
  const activeRef = useRef<HTMLButtonElement>(null);
  const hasLongNames = useMedia(ROOMY, true);
  const weeks = fullWeeksOf(active, context.weekStart);

  function choose(day: LocalDate) {
    if (day !== active) {
      flushSync(() => onWalk(day));
      // In another month, the day has another place.
      activeRef.current?.focus();
    }
    if (!isWide) announce(`Selected ${labelOf(day)}.`);
    else if (isSameMonth(day, active)) onList(day);
  }

  /** "Thursday 4 March 2027, 3 tasks". There is no number before it is known. */
  const labelOf = (day: LocalDate) =>
    isKnown ? `${fullDate(day, context)}, ${taskCount(tasksOn(day).length)}` : fullDate(day, context);

  /** What the buttons of the days share. */
  const buttonProps = (day: LocalDate) => ({
    ref: day === active ? activeRef : undefined,
    type: "button" as const,
    tabIndex: day === active ? 0 : -1,
    "aria-label": labelOf(day),
    "aria-current": day === context.today ? ("date" as const) : undefined,
    onClick: () => choose(day),
  });

  const table = { "aria-labelledby": titleId, active, activeRef, onActive: onWalk, hasLongNames };
  if (isWide) {
    return (
      <MonthTable {...table} className="h-full w-full table-fixed border-separate border-spacing-0" headStyle="border-b border-border-hairline">
        {weeks.map((week, index) => (
          <MonthWeek
            key={index}
            {...actions}
            week={week}
            month={active}
            tasksOn={tasksOn}
            buttonProps={buttonProps}
            onList={onList}
            onAdd={onAdd}
          />
        ))}
      </MonthTable>
    );
  }
  return (
    <>
      <div className="px-4 pt-2 pb-3 sm:px-6">
        <MonthTable {...table} className="w-full table-fixed">
          {weeks.map((week, index) => (
            <tr key={index}>
              {week.map((day, column) => (
                <td key={column} className="p-0">
                  {day ? (
                    <CountedDay
                      {...buttonProps(day)}
                      day={day}
                      tasks={isKnown ? tasksOn(day) : []}
                      isChosen={day === active}
                      isOutside={!isSameMonth(day, active)}
                    />
                  ) : null}
                </td>
              ))}
            </tr>
          ))}
        </MonthTable>
      </div>
      <ChosenDay
        {...actions}
        day={active}
        tasks={tasksOn(active)}
        isKnown={isKnown}
        onAdd={() => onAdd(active)}
        onOpenDay={() => onOpenDay(active)}
      />
    </>
  );
}

/** A day with the number of its tasks. */
export function CountedDay({
  day,
  tasks,
  isChosen,
  isOutside,
  isTarget = false,
  ...button
}: ComponentProps<"button"> & {
  day: LocalDate;
  tasks: StoredTask[];
  isChosen: boolean;
  isOutside: boolean;
  /** Whether a dragged task would go to this day. */
  isTarget?: boolean;
}) {
  const context = useDates();
  const isLate = tasks.some((task) => isOverdue(task, context));
  const look = isChosen
    ? "bg-accent-primary font-medium text-accent-primary-ink"
    : `hover:bg-surface-hover ${isTarget ? "bg-surface-active" : isOutside ? "bg-surface-canvas text-ink-secondary" : ""} ${
        day === context.today ? "font-semibold ring-1 ring-date-today-ink ring-inset" : ""
      }`;
  return (
    <button
      {...button}
      aria-pressed={isChosen}
      className={`relative flex min-h-11 w-full flex-col items-center gap-0.5 rounded-lg pt-1.5 text-sm leading-5 tabular-nums focus-visible:z-10 ${focusRing} ${look}`}
    >
      {dayNumber(day, isOutside, context)}
      {tasks.length > 0 ? (
        <span
          className={`text-[11px] leading-none font-normal ${isChosen ? "" : isLate ? "text-danger-ink" : "text-ink-secondary"}`}
        >
          {tasks.length}
        </span>
      ) : null}
    </button>
  );
}

function ChosenDay({
  day,
  tasks,
  isKnown,
  onAdd,
  onOpenDay,
  ...actions
}: TaskActions & {
  day: LocalDate;
  tasks: StoredTask[];
  isKnown: boolean;
  onAdd: () => void;
  onOpenDay: () => void;
}) {
  const id = useId();
  const context = useDates();
  return (
    <section aria-labelledby={id} className="border-t border-border-hairline px-4 py-2 sm:px-6">
      <div className="flex items-center gap-1">
        <h2 id={id} className="min-w-0 flex-1 text-sm font-semibold">
          <DayHeadingText day={day} count={isKnown ? tasks.length : null} />
        </h2>
        <button
          type="button"
          onClick={onOpenDay}
          className={`h-11 shrink-0 rounded-lg px-2 text-xs font-medium hover:bg-surface-hover ${focusRing}`}
        >
          Open day
        </button>
        <AddButton label={`Add task on ${fullDate(day, context)}`} className="size-11" onClick={onAdd} />
      </div>
      {tasks.length > 0 ? (
        <DayRows {...actions} day={day} tasks={tasks} />
      ) : isKnown ? (
        <div className="py-8 text-center text-sm">
          <p>No tasks on this day.</p>
          <button type="button" onClick={onAdd} className={`${secondaryButton} mt-4`}>
            Add a task
          </button>
        </div>
      ) : null}
    </section>
  );
}
