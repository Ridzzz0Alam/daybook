"use client";

import { Draggable, Droppable } from "@hello-pangea/dnd";
import { type ReactNode, useId, useRef } from "react";
import { flushSync } from "react-dom";
import { ActionMenu } from "../../shell/action-menu";
import { insetFocusRing } from "../../shell/styles";
import { useDelete } from "../../trash/use-delete";
import { DragHandle, draggableRow, draggingOver, DropLine, liftedRow, Reorder } from "../rows/reorder";
import { CompleteCheckbox, PriorityPill } from "../task-parts";
import { type StoredTask, subtasksOf } from "../store/task-state";
import type { TaskView } from "../store/task-store";
import { useStepActions } from "../rows/use-step-actions";
import type { TaskChanges } from "../actions/use-task-changes";

/** Tailwind's `h-11`. */
const ROW_HEIGHT = "2.75rem";

/**
 * The subtasks of an open task, with the field to add one (`children`) below them. They are ticked for the current
 * occurrence of a repeating task, so in the detail of a later one they have no checkboxes.
 */
export function Subtasks({
  task,
  view,
  changes,
  scope,
  onOpen,
  children,
}: {
  task: StoredTask;
  view: TaskView;
  changes: TaskChanges;
  /** The part of the page that says so if one could not be deleted. */
  scope: string;
  onOpen: (id: string) => void;
  children: ReactNode;
}) {
  const headingId = useId();
  const subtasks = subtasksOf(view, task.id);
  const total = subtasks.length;
  const { isLater = false } = task;
  const stepActions = useStepActions(subtasks, total, changes.moveTask);
  const { deleteTask } = useDelete();
  const section = useRef<HTMLElement>(null);

  /** The focus goes to the next subtask, or to the field to add one. */
  function remove(subtask: StoredTask, index: number) {
    const neighbour = subtasks[index + 1] ?? subtasks[index - 1];
    flushSync(() => void deleteTask(subtask, scope));
    const next = neighbour ? `[data-subtask="${neighbour.id}"] > button` : "input";
    section.current?.querySelector<HTMLElement>(next)?.focus();
  }

  return (
    <section ref={section} aria-labelledby={headingId}>
      <h2 id={headingId} className="text-sm font-medium">
        Subtasks
        {total > 0 ? (
          <span className="ml-1 font-normal text-ink-secondary tabular-nums">
            ({isLater ? total : `${task.completedSubtaskCount}/${task.subtaskCount}`})
          </span>
        ) : null}
      </h2>
      {isLater && total > 0 ? (
        <p className="mt-1 text-xs text-ink-secondary">Subtasks can be ticked on the current date.</p>
      ) : null}
      {total > 0 ? (
        <Reorder tasks={subtasks} total={total} onMove={changes.moveTask}>
          {(dropIndex) => (
            <Droppable droppableId="subtasks">
              {({ innerRef, droppableProps, placeholder }) => (
                <ul
                  ref={innerRef}
                  {...droppableProps}
                  aria-label="Subtasks"
                  className={`relative mt-1 ${dropIndex === null ? "" : draggingOver}`}
                >
                  {subtasks.map((subtask, index) => (
                    <Draggable key={subtask.id} draggableId={subtask.id} index={index}>
                      {(draggable, { isDragging }) => (
                        <li
                          ref={draggable.innerRef}
                          {...draggable.draggableProps}
                          data-subtask={subtask.id}
                          data-lifted={isDragging ? "" : undefined}
                          className={`group/row flex h-11 items-center gap-1 border-b border-border-hairline ${draggableRow} ${isDragging ? liftedRow : ""}`}
                        >
                          <DragHandle title={subtask.title} handleProps={draggable.dragHandleProps} />
                          {isLater ? null : (
                            <CompleteCheckbox
                              task={subtask}
                              onChange={(completed) => void changes.setCompleted(subtask, completed)}
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => onOpen(subtask.id)}
                            className={`h-full min-w-0 flex-1 truncate rounded-lg text-left text-sm ${insetFocusRing} ${
                              subtask.completedAt && !isLater ? "text-ink-secondary line-through" : ""
                            }`}
                          >
                            {subtask.title}
                          </button>
                          <PriorityPill priority={subtask.priority} />
                          <ActionMenu
                            id={`subtask-actions-${subtask.id}`}
                            label={`Actions for ${subtask.title}`}
                            actions={[
                              ...stepActions(subtask),
                              { label: "Delete", onSelect: () => remove(subtask, index) },
                            ]}
                          />
                        </li>
                      )}
                    </Draggable>
                  ))}
                  {placeholder}
                  <DropLine index={dropIndex} rowHeight={ROW_HEIGHT} />
                </ul>
              )}
            </Droppable>
          )}
        </Reorder>
      ) : null}
      <div className="mt-2">{children}</div>
    </section>
  );
}
