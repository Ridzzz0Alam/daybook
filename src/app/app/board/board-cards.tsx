"use client";

import { Draggable, type DroppableProvided } from "@hello-pangea/dnd";
import { observeElementOffset, useVirtualizer } from "@tanstack/react-virtual";
import { type RefObject, useEffect, useEffectEvent } from "react";
import { secondaryButton } from "../shell/styles";
import { draggableRow, draggingOver, DropLine, liftedRow } from "../tasks/rows/reorder";
import type { RowActions } from "../tasks/rows/task-row";
import type { StoredTask } from "../tasks/store/task-state";
import type { MorePages } from "../tasks/store/use-pages";
import { BoardCardContent, boardCard } from "./board-card";
import { CARD, HEADER, SLOT } from "./geometry";

/** Cards kept ready above and below the visible ones. */
const OVERSCAN = 2;

/** For the HTML from the server, which cannot know the height of the window. */
const SERVER_RECT = { width: 0, height: 720 };

/** The cards of one column. Only those in view are in the page, and none while the column itself is out of view. */
export function BoardCards({
  label,
  tasks,
  total,
  knownCount,
  more,
  track,
  isShown,
  droppable,
  isMakingRoom,
  dropIndex,
  isDragging,
  liftedId,
  ...actions
}: RowActions & {
  label: string;
  tasks: StoredTask[];
  /** How many there are, also those that are not loaded yet. */
  total: number;
  /** After this many, there may be others in between that are not loaded yet. */
  knownCount: number;
  more: MorePages;
  track: RefObject<HTMLDivElement | null>;
  isShown: boolean;
  droppable: DroppableProvided;
  /** A card from another column is over this one, so it needs one more place. */
  isMakingRoom: boolean;
  dropIndex: number | null;
  isDragging: boolean;
  liftedId: string | null;
}) {
  // eslint-disable-next-line react-hooks/incompatible-library -- only says that the React Compiler, not used here, skips this
  const virtualizer = useVirtualizer({
    count: tasks.length,
    getScrollElement: () => track.current,
    // Without this, it does not know about scrolling from before React was ready, and shows no cards there.
    observeElementOffset: (instance, onChange) => {
      onChange(instance.scrollElement?.scrollTop ?? 0, false);
      return observeElementOffset(instance, onChange);
    },
    estimateSize: () => SLOT,
    getItemKey: (index) => tasks[index]?.id ?? index,
    overscan: OVERSCAN,
    scrollMargin: HEADER,
    initialRect: SERVER_RECT,
  });
  const items = isShown ? virtualizer.getVirtualItems() : [];

  const needsMore = isShown && (items.at(-1)?.index ?? -1) >= knownCount - 1;
  const { status } = more;
  const loadMore = useEffectEvent(() => more.load());
  useEffect(() => {
    if (needsMore && status === "ready") loadMore();
  }, [needsMore, status, knownCount]);

  return (
    <>
      <ul
        ref={droppable.innerRef}
        {...droppable.droppableProps}
        aria-label={label}
        className={`relative flex-1 ${isDragging ? draggingOver : ""}`}
        style={{ minHeight: (tasks.length + (isMakingRoom ? 1 : 0)) * SLOT }}
      >
        {items.map(({ index }) => {
          const task = tasks[index];
          if (!task) return null;
          return (
            <Draggable key={task.id} draggableId={task.id} index={index}>
              {(draggable) => (
                <li
                  ref={draggable.innerRef}
                  {...draggable.draggableProps}
                  data-task={task.id}
                  data-lifted={task.id === liftedId || undefined}
                  aria-setsize={total}
                  aria-posinset={index + 1}
                  // Placed with `top`: dragging uses `transform`.
                  style={{ height: CARD, marginBottom: SLOT - CARD, top: index * SLOT, ...draggable.draggableProps.style }}
                  className={`absolute inset-x-0 ${boardCard} ${draggableRow} ${
                    task.id === actions.openId ? "border-border-control" : "border-border-hairline hover:border-border-control"
                  } ${task.id === liftedId ? liftedRow : ""}`}
                >
                  <BoardCardContent {...actions} task={task} handle={draggable.dragHandleProps} />
                </li>
              )}
            </Draggable>
          );
        })}
        <DropLine index={dropIndex} rowHeight={`${SLOT}px`} />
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
    </>
  );
}
