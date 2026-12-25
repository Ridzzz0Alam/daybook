"use client";

import { Draggable, type DraggableProvided, type DroppableProvided } from "@hello-pangea/dnd";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useEffectEvent, useRef } from "react";
import { secondaryButton } from "../../shell/styles";
import { draggableRow, draggingOver, DropLine } from "./reorder";
import { type RowActions, TaskRowContent, taskRow } from "./task-row";
import type { StoredTask } from "../store/task-state";
import type { MorePages } from "../store/use-pages";

const ROW_HEIGHT = 48;
const ROW_HEIGHT_WITH_CONTEXT = 64;

/** Rows kept ready above and below the visible ones. The next page is asked for when the last of these is reached. */
const OVERSCAN = 10;

/** For the HTML from the server, which cannot know the height of the window. */
const SERVER_RECT = { width: 0, height: 720 };

export type TaskRowsProps = RowActions & {
  label: string;
  tasks: StoredTask[];
  /** -1 if it is not known. */
  total: number;
  more: MorePages;
  className: string;
  /** For rows that can be dragged. */
  drag?: { droppable: DroppableProvided; dropIndex: number | null };
};

/** The scrolling rows of one list. Only those in view are in the page, however many tasks there are. */
export function TaskRows({ label, tasks, total, more, className, drag, ...actions }: TaskRowsProps) {
  const rowHeight = actions.contextOf ? ROW_HEIGHT_WITH_CONTEXT : ROW_HEIGHT;
  const scroller = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library -- only says that the React Compiler, not used here, skips this
  const virtualizer = useVirtualizer({
    count: tasks.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => rowHeight,
    getItemKey: (index) => tasks[index]?.id ?? index,
    overscan: OVERSCAN,
    initialRect: SERVER_RECT,
  });
  const items = virtualizer.getVirtualItems();

  const isAtEnd = (items.at(-1)?.index ?? -1) >= tasks.length - 1;
  const { status } = more;
  const loadMore = useEffectEvent(() => more.load());
  useEffect(() => {
    if (isAtEnd && status === "ready") loadMore();
  }, [isAtEnd, status, tasks.length]);

  function renderRow(task: StoredTask, index: number, draggable?: DraggableProvided) {
    return (
      <li
        key={task.id}
        ref={draggable?.innerRef}
        {...draggable?.draggableProps}
        data-task={task.id}
        aria-setsize={total}
        aria-posinset={index + 1}
        // Placed with `top`: dragging uses `transform`.
        style={{ height: rowHeight, top: index * rowHeight, ...draggable?.draggableProps.style }}
        className={`absolute inset-x-0 ${taskRow} ${draggable ? draggableRow : ""} ${
          task.id === actions.openId ? "bg-surface-active" : "hover:bg-surface-hover"
        }`}
      >
        <TaskRowContent {...actions} task={task} handle={draggable?.dragHandleProps} />
      </li>
    );
  }

  return (
    <div
      ref={(element) => {
        scroller.current = element;
        drag?.droppable.innerRef(element);
      }}
      {...drag?.droppable.droppableProps}
      className={`min-h-0 flex-1 overflow-y-auto ${className}`}
    >
      <ul
        aria-label={label}
        className={`relative ${drag && drag.dropIndex !== null ? draggingOver : ""}`}
        style={{ height: virtualizer.getTotalSize() }}
      >
        {items.map(({ index }) => {
          const task = tasks[index];
          if (!task) return null;
          if (!drag) return renderRow(task, index);
          return (
            <Draggable key={task.id} draggableId={task.id} index={index}>
              {(draggable) => renderRow(task, index, draggable)}
            </Draggable>
          );
        })}
        {drag ? <DropLine index={drag.dropIndex} rowHeight={`${rowHeight}px`} /> : null}
      </ul>
      {status === "loading" ? (
        <p role="status" className="py-3 text-center text-sm text-ink-secondary">
          Loading more tasks…
        </p>
      ) : null}
      {status === "failed" ? (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-3 py-3 text-sm text-danger-ink">
          Could not load more tasks.
          <button type="button" onClick={() => more.load()} className={`${secondaryButton} text-ink-primary`}>
            Try again
          </button>
        </div>
      ) : null}
    </div>
  );
}
