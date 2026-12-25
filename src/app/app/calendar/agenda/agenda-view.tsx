"use client";

import { type ReactNode, useId } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import { dueText } from "../../dates/date-text";
import { useDates } from "../../dates/dates-provider";
import { busyStyle, secondaryButton } from "../../shell/styles";
import type { StoredTask } from "../../tasks/store/task-state";
import { AddButton } from "../shared/add-button";
import { PERIOD_DAYS } from "../address";
import type { Agenda } from "./agenda";
import { describeTask, fullDate } from "../calendar-text";
import { DayHeadingText, DayRows, type TaskActions, TaskRowList } from "../shared/day-rows";

/** The tasks as headings and lists: what is overdue, and then the days that have tasks. */
export function AgendaView({
  agenda,
  onToggleOverdue,
  onAdd,
  ...actions
}: TaskActions & {
  agenda: Agenda;
  onToggleOverdue: (task: StoredTask, completed: boolean) => void;
  onAdd: (day: LocalDate) => void;
}) {
  const context = useDates();
  const { overdue, days } = agenda;
  const { listNameOf } = actions;

  return (
    <div className="space-y-6">
      {overdue.length > 0 ? (
        <Section heading={`Overdue (${overdue.length})`} look="text-danger-ink">
          <TaskRowList
            {...actions}
            tasks={overdue}
            descriptionOf={(task) => describeTask(`Due: ${dueText(task, context)?.text}`, task, listNameOf(task))}
            onToggle={onToggleOverdue}
          />
        </Section>
      ) : null}
      {days.map(({ day, tasks }) => (
        <Section
          key={day}
          heading={<DayHeadingText day={day} count={tasks.length} />}
          look={day === context.today ? "text-date-today-ink" : "text-ink-primary"}
          action={
            <AddButton
              label={`Add task on ${fullDate(day, context)}`}
              className="size-11 lg:size-9"
              onClick={() => onAdd(day)}
            />
          }
        >
          <DayRows {...actions} day={day} tasks={tasks} />
        </Section>
      ))}
    </div>
  );
}

function Section({
  heading,
  look,
  action,
  children,
}: {
  heading: ReactNode;
  look: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <div className="flex items-center justify-between gap-2">
        <h2 id={id} className={`py-1 text-xs font-semibold tracking-wider uppercase ${look}`}>
          {heading}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyAgenda({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="py-16 text-center text-sm">
      <p>No tasks scheduled in this range.</p>
      <p className="mt-1 text-ink-secondary">Add a task for this period, or move to another date.</p>
      <button type="button" onClick={onAdd} className={`${secondaryButton} mt-4`}>
        Add a task
      </button>
    </div>
  );
}

/** One button in all its states, so that it keeps the focus. */
export function LoadMore({ status, onLoad }: { status: "loading" | "ready" | "failed"; onLoad: () => void }) {
  const isLoading = status === "loading";
  const label = { loading: "Loading more days…", ready: `Load ${PERIOD_DAYS} more days`, failed: "Try again" }[status];
  return (
    <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
      {status === "failed" ? (
        <p role="alert" className="text-danger-ink">
          Could not load more days.
        </p>
      ) : null}
      <button
        type="button"
        aria-disabled={isLoading ? "true" : undefined}
        aria-busy={isLoading ? "true" : undefined}
        onClick={() => {
          if (!isLoading) onLoad();
        }}
        className={`${secondaryButton} ${busyStyle}`}
      >
        {label}
      </button>
    </div>
  );
}
