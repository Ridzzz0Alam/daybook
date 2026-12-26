import type { DraggableProvidedDragHandleProps } from "@hello-pangea/dnd";
import { type ReactNode, useId } from "react";
import type { Tag } from "@/modules/tags/domain/tags";
import { hasDates } from "@/modules/tasks/domain/schedule";
import { DueBadge } from "../../dates/due-badge";
import { RepeatMark } from "../../repeats/repeat-mark";
import { ActionMenu, type MenuAction } from "../../shell/action-menu";
import { insetFocusRing } from "../../shell/styles";
import { TagPills, tagsOn } from "../../tags/tag-pills";
import { DragHandle } from "./reorder";
import { isOpenRow } from "../store/repeat-state";
import { CompleteCheckbox, pill, PriorityPill, SubtaskProgress } from "../task-parts";
import type { StoredTask } from "../store/task-state";

export type RowActions = {
  /** The tags that a row shows if its task has them, by name. */
  tags: Tag[];
  /** For a page with tasks from more than one list. */
  listNameOf?: (task: StoredTask) => string | undefined;
  /** A second line in every row. It also says what is a subtask, so there is no label for that. */
  contextOf?: (task: StoredTask) => ReactNode;
  /** For a page that shows a day: when the task is on it. This takes the place of the due date, and comes before the title. */
  timeOf?: (task: StoredTask) => ReactNode;
  /** What a screen reader hears after the title, if that is more than the date and the context. */
  descriptionOf?: (task: StoredTask) => string;
  /** As `isOpenRow` takes it. */
  openId: string | null;
  actionsFor: (task: StoredTask) => MenuAction[];
  onToggle: (task: StoredTask, completed: boolean) => void;
  onOpen: (task: StoredTask) => void;
};

/** The class of the row around `TaskRowContent`, which goes by the width of the row: beside an open task it is narrow too. */
export const taskRow = "group/row @container/row flex items-center gap-1 border-b border-border-hairline";

/** The title with the due date beside it, in a button that is wide enough for both. In a narrow row, the date is below. */
const datedTitle =
  "relative grid content-center gap-y-px grid-cols-[minmax(0,1fr)] @xl/row:min-w-56 @xl/row:flex-[1_1_16rem] @xl/row:gap-x-2";
const dateAfter = "@xl/row:grid-cols-[minmax(0,1fr)_auto]";
const timeBefore = "@xl/row:grid-cols-[7rem_minmax(0,1fr)] @xl/row:items-center";

/**
 * In a narrow row, the line with the date and the context goes on under the pills, which are on the line of the title. It
 * has all the width up to the menu, and so has the focus ring, to go around it: the row without the checkbox and the gaps
 * (3.5rem), the handle and the menu. Without a handle there is one gap less.
 */
const datedPills = "*:relative *:-top-2.5 @xl/row:*:top-0";
const partWidths = "[--menu:2.75rem] lg:[--menu:2.5rem]";
const handleWidth = "[--handle:2.25rem] pointer-coarse:[--handle:2.5rem]";
const noHandle = "[--handle:-0.25rem]";
const secondLine = "flex items-center gap-2 w-[calc(100cqw-3.5rem-var(--handle)-var(--menu))] @xl/row:contents";
const datedFocusRing =
  "outline-none after:absolute after:inset-y-0 after:left-0 after:w-[calc(100cqw-3.5rem-var(--handle)-var(--menu))] after:rounded-lg focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-focus-ring @xl/row:after:w-full";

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
  timeOf,
  descriptionOf,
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
  const descriptionId = `${id}-description`;
  const isDated = hasDates(task);
  const dated = `${datedTitle} ${timeOf ? timeBefore : dateAfter} ${datedFocusRing} ${partWidths} ${handle === undefined ? noHandle : handleWidth}`;
  const hasParts = isDated || contextOf !== undefined;
  const partIds = `${isDated ? dueId : ""} ${contextOf ? contextId : ""}`.trim();
  const titleStyle = task.completedAt ? "text-ink-secondary line-through" : "";
  return (
    <>
      {handle === undefined ? null : <DragHandle title={task.title} handleProps={handle} />}
      <CompleteCheckbox task={task} onChange={(completed) => onToggle(task, completed)} />
      <button
        type="button"
        aria-current={isOpenRow(task, openId) ? "true" : undefined}
        aria-labelledby={hasParts ? titleId : undefined}
        aria-describedby={descriptionOf ? descriptionId : partIds || undefined}
        onClick={() => onOpen(task)}
        className={`h-full min-w-16 flex-[1_1_7rem] rounded-lg text-left text-sm ${
          isDated ? dated : `truncate ${insetFocusRing}`
        } ${hasParts ? "" : titleStyle}`}
      >
        {hasParts ? (
          <>
            <span
              id={titleId}
              className={`block truncate ${titleStyle} ${timeOf ? "@xl/row:col-start-2 @xl/row:row-start-1" : ""}`}
            >
              {task.title}
            </span>
            <span className={isDated ? secondLine : "contents"}>
              {timeOf ? (
                <span
                  id={dueId}
                  className="flex min-w-0 items-center gap-1 text-xs text-ink-secondary tabular-nums @xl/row:col-start-1 @xl/row:row-start-1"
                >
                  <span className="min-w-0 truncate py-0.5 @xl/row:whitespace-normal">{timeOf(task)}</span>
                  <RepeatMark task={task} />
                </span>
              ) : (
                <DueBadge
                  id={dueId}
                  task={task}
                  className={`max-w-full shrink-0 @xl/row:col-start-2 @xl/row:row-start-1 @xl/row:self-center ${contextOf ? "@xl/row:row-span-2" : ""}`}
                />
              )}
              {contextOf ? (
                <span
                  id={contextId}
                  className={`block min-w-0 truncate text-xs text-ink-secondary ${isDated ? "@xl/row:col-start-1" : "mt-0.5"}`}
                >
                  {contextOf(task)}
                </span>
              ) : null}
            </span>
          </>
        ) : (
          task.title
        )}
      </button>
      {descriptionOf ? (
        <span id={descriptionId} hidden>
          {descriptionOf(task)}
        </span>
      ) : null}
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
      <ActionMenu id={`${id}-actions`} label={`Actions for ${task.title}`} actions={actionsFor(task)} disabled={task.isUnsaved} />
    </>
  );
}
