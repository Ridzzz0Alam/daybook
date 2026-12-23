"use client";

import { type ReactNode, useId } from "react";
import { insetFocusRing } from "../shell/styles";
import { CompleteCheckbox, PriorityPill } from "./task-parts";
import { type StoredTask, subtasksOf } from "./task-state";
import type { TaskView } from "./task-store";
import type { TaskChanges } from "./use-task-changes";

/** The subtasks of an open task, with the field to add one (`children`) below them. */
export function Subtasks({
  task,
  view,
  changes,
  onOpen,
  children,
}: {
  task: StoredTask;
  view: TaskView;
  changes: TaskChanges;
  onOpen: (id: string) => void;
  children: ReactNode;
}) {
  const headingId = useId();
  const subtasks = subtasksOf(view, task.id);
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="text-sm font-medium">
        Subtasks
        {subtasks.length > 0 ? (
          <span className="ml-1 font-normal text-ink-secondary tabular-nums">
            ({task.completedSubtaskCount}/{task.subtaskCount})
          </span>
        ) : null}
      </h2>
      {subtasks.length > 0 ? (
        <ul aria-label="Subtasks" className="mt-1">
          {subtasks.map((subtask) => (
            <li key={subtask.id} className="flex min-h-11 items-center gap-1 border-b border-border-hairline">
              <CompleteCheckbox task={subtask} onChange={(completed) => changes.setCompleted(subtask, completed)} />
              <button
                type="button"
                onClick={() => onOpen(subtask.id)}
                className={`min-h-11 min-w-0 flex-1 truncate rounded-lg text-left text-sm ${insetFocusRing} ${
                  subtask.completedAt ? "text-ink-secondary line-through" : ""
                }`}
              >
                {subtask.title}
              </button>
              <PriorityPill priority={subtask.priority} />
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mt-2">{children}</div>
    </section>
  );
}
