import type { DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import type { ReactNode } from "react";
import type { Tag } from "@/modules/tags/domain/tags";
import { ActionMenu, type MenuAction } from "../shell/action-menu";
import { insetFocusRing } from "../shell/styles";
import { TagPills, tagsOn } from "../tags/tag-pills";
import { DragHandle } from "./reorder";
import { CompleteCheckbox, pill, PriorityPill, SubtaskProgress } from "./task-parts";
import type { StoredTask } from "./task-state";

export type RowActions = {
  /** The tags that a row shows if its task has them, by name. */
  tags: Tag[];
  /** For a page with tasks from more than one list. */
  listNameOf?: (task: StoredTask) => string | undefined;
  /** A second line in every row. It also says what is a subtask, so there is no label for that. */
  contextOf?: (task: StoredTask) => ReactNode;
  openId: string | null;
  actionsFor: (task: StoredTask) => MenuAction[];
  onToggle: (task: StoredTask, completed: boolean) => void;
  onOpen: (task: StoredTask) => void;
};

/** The class of the row around `TaskRowContent`. */
export const taskRow = "group/row flex items-center gap-1 border-b border-border-hairline";

/**
 * What is in the row of a task. Where it is too narrow, the names of the list and the tags give way before the title.
 * `handle` is left out where tasks have no order of their own.
 */
export function TaskRowContent({
  task,
  handle,
  tags,
  listNameOf,
  contextOf,
  openId,
  actionsFor,
  onToggle,
  onOpen,
}: RowActions & { task: StoredTask; handle?: DraggableProvidedDragHandleProps | null }) {
  const listName = listNameOf?.(task);
  const titleId = `task-title-${task.id}`;
  const contextId = `task-context-${task.id}`;
  const titleStyle = task.completedAt ? "text-ink-secondary line-through" : "";
  return (
    <>
      {handle === undefined ? null : <DragHandle title={task.title} handleProps={handle} />}
      <CompleteCheckbox task={task} onChange={(completed) => onToggle(task, completed)} />
      <button
        type="button"
        aria-current={task.id === openId ? "true" : undefined}
        aria-labelledby={contextOf ? titleId : undefined}
        aria-describedby={contextOf ? contextId : undefined}
        onClick={() => onOpen(task)}
        className={`h-full min-w-16 flex-[1_1_7rem] truncate rounded-lg text-left text-sm ${insetFocusRing} ${
          contextOf ? "" : titleStyle
        }`}
      >
        {contextOf ? (
          <>
            <span id={titleId} className={`block truncate ${titleStyle}`}>
              {task.title}
            </span>
            <span id={contextId} className="mt-0.5 block truncate text-xs text-ink-secondary">
              {contextOf(task)}
            </span>
          </>
        ) : (
          task.title
        )}
      </button>
      {task.parentId && !contextOf ? (
        <span className={`shrink-0 ${pill} bg-surface-active text-ink-secondary`}>Subtask</span>
      ) : null}
      <SubtaskProgress completed={task.completedSubtaskCount} total={task.subtaskCount} />
      {listName ? (
        <span className={`max-w-32 min-w-0 shrink-[4] truncate border max-sm:max-w-16 border-border-hairline ${pill} text-ink-secondary`}>
          <span className="sr-only">List: </span>
          {listName}
        </span>
      ) : null}
      <PriorityPill priority={task.priority} />
      <TagPills tags={tagsOn(task, tags)} />
      <ActionMenu id={`task-actions-${task.id}`} label={`Actions for ${task.title}`} actions={actionsFor(task)} />
    </>
  );
}
