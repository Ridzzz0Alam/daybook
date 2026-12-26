import type { DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { DueBadge } from "../dates/due-badge";
import { ActionMenu } from "../shell/action-menu";
import { insetFocusRing } from "../shell/styles";
import { TagPills, tagsOn } from "../tags/tag-pills";
import { DragHandle } from "../tasks/rows/reorder";
import { CompleteCheckbox, PriorityPill, SubtaskProgress } from "../tasks/task-parts";
import type { RowActions } from "../tasks/rows/task-row";
import type { StoredTask } from "../tasks/store/task-state";

/** The class of the card around `BoardCardContent`. Its height is `CARD`. */
export const boardCard =
  "group/row grid grid-cols-[2.75rem_minmax(0,1fr)_auto] grid-rows-[2.75rem_2.75rem] items-center rounded-lg border bg-surface-card p-[3px] shadow-xs";

/** What is in the card of a task. Its parts have the same order as in a row, for the keyboard. */
export function BoardCardContent({
  task,
  handle,
  tags,
  openId,
  actionsFor,
  onToggle,
  onOpen,
}: RowActions & { task: StoredTask; handle: DraggableProvidedDragHandleProps | null }) {
  return (
    <>
      <div className="col-start-1 row-start-2 flex justify-center">
        <DragHandle title={task.title} handleProps={handle} />
      </div>
      <div className="col-start-1 row-start-1">
        <CompleteCheckbox task={task} onChange={(completed) => onToggle(task, completed)} />
      </div>
      <button
        type="button"
        aria-current={task.id === openId ? "true" : undefined}
        onClick={() => onOpen(task)}
        className={`col-span-2 col-start-2 row-start-1 h-full min-w-0 rounded-lg pr-2 text-left text-sm leading-5 ${insetFocusRing}`}
      >
        <span className="line-clamp-2 break-words">{task.title}</span>
      </button>
      <div className="col-start-2 row-start-2 flex min-w-0 flex-col gap-0.5 overflow-hidden">
        <DueBadge task={task} className="max-w-full self-start" />
        <div className="flex min-w-0 items-center gap-1 empty:hidden">
          <SubtaskProgress completed={task.completedSubtaskCount} total={task.subtaskCount} />
          <PriorityPill priority={task.priority} />
          <TagPills tags={tagsOn(task, tags)} isNarrow />
        </div>
      </div>
      <div className="col-start-3 row-start-2">
        <ActionMenu id={`task-actions-${task.id}`} label={`Actions for ${task.title}`} actions={actionsFor(task)} disabled={task.isUnsaved} />
      </div>
    </>
  );
}
