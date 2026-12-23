"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useEffectEvent, useRef } from "react";
import { ActionMenu, type MenuAction } from "../shell/action-menu";
import { insetFocusRing, secondaryButton } from "../shell/styles";
import { CompleteCheckbox, PriorityPill, SubtaskProgress } from "./task-parts";
import type { StoredTask } from "./task-state";
import type { MorePages } from "./use-pages";

const ROW_HEIGHT = 48;

/** Rows kept ready above and below the visible ones. The next page is asked for when the last of these is reached. */
const OVERSCAN = 10;

/** For the HTML from the server, which cannot know the height of the window. */
const SERVER_RECT = { width: 0, height: 720 };

/** The scrolling rows of one list. Only those in view are in the page, however many tasks there are. */
export function TaskRows({
  label,
  tasks,
  total,
  openId,
  more,
  actionsFor,
  onToggle,
  onOpen,
  className,
}: {
  label: string;
  tasks: StoredTask[];
  total: number;
  openId: string | null;
  more: MorePages;
  actionsFor: (task: StoredTask) => MenuAction[];
  onToggle: (task: StoredTask, completed: boolean) => void;
  onOpen: (task: StoredTask) => void;
  className: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line react-hooks/incompatible-library -- only says that the React Compiler, not used here, skips this
  const virtualizer = useVirtualizer({
    count: tasks.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_HEIGHT,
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

  return (
    <div ref={scroller} className={`min-h-0 flex-1 overflow-y-auto ${className}`}>
      <ul aria-label={label} className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {items.map(({ index, key, start }) => {
          const task = tasks[index];
          if (!task) return null;
          return (
            <li
              key={key}
              data-task={task.id}
              aria-setsize={total}
              aria-posinset={index + 1}
              style={{ height: ROW_HEIGHT, transform: `translateY(${start}px)` }}
              className={`absolute inset-x-0 top-0 flex items-center gap-1 border-b border-border-hairline ${
                task.id === openId ? "bg-surface-active" : "hover:bg-surface-hover"
              }`}
            >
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
            </li>
          );
        })}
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
