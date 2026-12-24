"use client";

import { type ReactNode, useId } from "react";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { dueText } from "../dates/date-text";
import { useDates } from "../dates/dates-provider";
import type { MenuAction } from "../shell/action-menu";
import { findListIn } from "../tasks/task-parts";
import { type RowActions, TaskRowContent, taskRow } from "../tasks/task-row";
import type { StoredTask } from "../tasks/task-state";
import type { Agenda } from "./agenda";
import { dayHeading, describeTask, timeOnDay } from "./calendar-text";

/** The tasks as headings and lists: what is overdue, and then the days that have tasks. */
export function AgendaView({
  agenda,
  overview,
  tags,
  openId,
  actionsFor,
  onOpen,
  onToggleOverdue,
  onToggle,
}: {
  agenda: Agenda;
  overview: ListOverview;
  tags: Tag[];
  openId: string | null;
  actionsFor: (task: StoredTask) => MenuAction[];
  onOpen: (task: StoredTask) => void;
  onToggleOverdue: (task: StoredTask, completed: boolean) => void;
  onToggle: (task: StoredTask, completed: boolean) => void;
}) {
  const context = useDates();
  const listNameOf = (task: StoredTask) => findListIn(overview, task.listId)?.name;
  const rowProps = { tags, listNameOf, openId, actionsFor, onOpen };

  return (
    <div className="space-y-6">
      {agenda.overdue.length > 0 ? (
        <Section
          {...rowProps}
          heading={`Overdue (${agenda.overdue.length})`}
          look="text-danger-ink"
          tasks={agenda.overdue}
          descriptionOf={(task) => describeTask(`Due: ${dueText(task, context)?.text}`, task, listNameOf(task))}
          onToggle={onToggleOverdue}
        />
      ) : null}
      {agenda.days.map(({ day, tasks }) => {
        const { text, spoken } = dayHeading(day, tasks.length, context);
        return (
          <Section
            {...rowProps}
            key={day}
            heading={
              <>
                <span className="sr-only normal-case">{spoken}</span>
                <span aria-hidden="true">
                  {text} <span className="font-normal text-ink-secondary">({tasks.length})</span>
                </span>
              </>
            }
            look={day === context.today ? "text-date-today-ink" : "text-ink-primary"}
            tasks={tasks}
            timeOf={(task) => timeOnDay(task, day, context).text}
            descriptionOf={(task) => describeTask(timeOnDay(task, day, context).spoken, task, listNameOf(task))}
            onToggle={onToggle}
          />
        );
      })}
    </div>
  );
}

function Section({
  heading,
  look,
  tasks,
  ...actions
}: RowActions & { heading: ReactNode; look: string; tasks: StoredTask[] }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={`py-1 text-xs font-semibold tracking-wider uppercase ${look}`}>
        {heading}
      </h2>
      <ul role="list">
        {tasks.map((task) => (
          <li
            key={task.id}
            data-task={task.id}
            className={`h-12 ${taskRow} ${task.id === actions.openId ? "bg-surface-active" : "hover:bg-surface-hover"}`}
          >
            <TaskRowContent {...actions} task={task} />
          </li>
        ))}
      </ul>
    </section>
  );
}
