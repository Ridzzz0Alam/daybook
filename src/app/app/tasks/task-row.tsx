import type { DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { ActionMenu, type MenuAction } from "../shell/action-menu";
import { insetFocusRing } from "../shell/styles";
import { DragHandle } from "./reorder";
import { CompleteCheckbox, PriorityPill, SubtaskProgress } from "./task-parts";
import type { StoredTask } from "./task-state";

export type RowActions = {
  openId: string | null;
  actionsFor: (task: StoredTask) => MenuAction[];
  onToggle: (task: StoredTask, completed: boolean) => void;
  onOpen: (task: StoredTask) => void;
};

/** The class of the row around `TaskRowContent`. */
export const taskRow = "group/row flex items-center gap-1 border-b border-border-hairline";

/** What is in the row of a task. `handle` is left out where tasks have no order of their own. */
export function TaskRowContent({
  task,
  handle,
  openId,
  actionsFor,
  onToggle,
  onOpen,
}: RowActions & { task: StoredTask; handle?: DraggableProvidedDragHandleProps | null }) {
  return (
    <>
      {handle === undefined ? null : <DragHandle title={task.title} handleProps={handle} />}
      <CompleteCheckbox task={task} onChange={(completed) => onToggle(task, completed)} />
      <button
        type="button"
        aria-current={task.id === openId ? "true" : undefined}
        onClick={() => onOpen(task)}
        className={`h-full min-w-0 flex-1 truncate rounded-lg text-left text-sm ${insetFocusRing} ${
          task.completedAt ? "text-ink-secondary line-through" : ""
        }`}
      >
        {task.title}
      </button>
      <SubtaskProgress completed={task.completedSubtaskCount} total={task.subtaskCount} />
      <PriorityPill priority={task.priority} />
      <ActionMenu id={`task-actions-${task.id}`} label={`Actions for ${task.title}`} actions={actionsFor(task)} />
    </>
  );
}
