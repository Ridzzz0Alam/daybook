import type { DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { type ReactNode, useId } from "react";
import type { Tag } from "@/modules/tags/domain/tags";
import { hasDates } from "@/modules/tasks/domain/schedule";
import { DueBadge } from "../dates/due-badge";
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

/** The class of the row around `TaskRowContent`, which goes by the width of the row: beside an open task it is narrow too. */
export const taskRow = "group/row @container/row flex items-center gap-1 border-b border-border-hairline";

/** The title with the due date beside it, in a button that is wide enough for both. In a narrow row, the date is below. */
const datedTitle =
  "grid content-center gap-x-2 gap-y-px grid-cols-[minmax(0,max-content)_minmax(0,1fr)] @xl/row:min-w-56 @xl/row:flex-[1_1_16rem] @xl/row:grid-cols-[minmax(0,1fr)_auto]";

/** In a narrow row, a date can be wider than its title and go on under the pills, which are on the line of the title. */
const datedPills = "*:relative *:-top-2.5 @xl/row:*:top-0";
const wideDate = "w-max max-w-[calc(100cqw-9rem)] @xl/row:max-w-full";

/**
 * What is in the row of a task. Where it is too narrow, the names of the list and the tags give way before the title, and
 * the due date goes below it, before the context. It is in the button, so that it opens the task too.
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
  const id = useId();
  const titleId = `${id}-title`;
  const contextId = `${id}-context`;
  const dueId = `${id}-due`;
  const isDated = hasDates(task);
  const hasParts = isDated || contextOf !== undefined;
  const titleStyle = task.completedAt ? "text-ink-secondary line-through" : "";
  return (
    <>
      {handle === undefined ? null : <DragHandle title={task.title} handleProps={handle} />}
      <CompleteCheckbox task={task} onChange={(completed) => onToggle(task, completed)} />
      <button
        type="button"
        aria-current={task.id === openId ? "true" : undefined}
        aria-labelledby={hasParts ? titleId : undefined}
        aria-describedby={hasParts ? `${isDated ? dueId : ""} ${contextOf ? contextId : ""}`.trim() : undefined}
        onClick={() => onOpen(task)}
        className={`h-full min-w-16 flex-[1_1_7rem] rounded-lg text-left text-sm ${insetFocusRing} ${
          isDated ? datedTitle : "truncate"
        } ${hasParts ? "" : titleStyle}`}
      >
        {hasParts ? (
          <>
            <span id={titleId} className={`block truncate ${titleStyle} ${isDated ? "col-span-2 @xl/row:col-span-1" : ""}`}>
              {task.title}
            </span>
            <DueBadge
              id={dueId}
              task={task}
              className={`${wideDate} justify-self-start @xl/row:col-start-2 @xl/row:row-start-1 @xl/row:self-center ${contextOf ? "@xl/row:row-span-2" : ""}`}
            />
            {contextOf ? (
              <span
                id={contextId}
                className={`block truncate text-xs text-ink-secondary ${isDated ? "self-center @xl/row:col-start-1" : "mt-0.5"}`}
              >
                {contextOf(task)}
              </span>
            ) : null}
          </>
        ) : (
          task.title
        )}
      </button>
      <div className={`contents ${isDated ? datedPills : ""}`}>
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
      </div>
      <ActionMenu id={`task-actions-${task.id}`} label={`Actions for ${task.title}`} actions={actionsFor(task)} />
    </>
  );
}
