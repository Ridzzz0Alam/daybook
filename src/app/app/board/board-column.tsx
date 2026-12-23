"use client";

import { Droppable } from "@hello-pangea/dnd";
import { type ReactNode, type RefObject, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ActionMenu, type MenuAction } from "../shell/action-menu";
import type { NeighbourTarget } from "../shell/neighbours";
import { focusRing } from "../shell/styles";
import { QuickAdd } from "../tasks/quick-add";
import { draggableRow, liftedRow } from "../tasks/reorder";
import type { RowActions } from "../tasks/task-row";
import { type ColumnState, compareOpen, type StoredTask } from "../tasks/task-state";
import type { TaskView } from "../tasks/task-store";
import { usePages } from "../tasks/use-pages";
import { useStepActions } from "../tasks/use-step-actions";
import { BoardCardContent, boardCard } from "./board-card";
import { BoardCards } from "./board-cards";
import type { BoardColumnData } from "./board-drag";
import { showCard } from "./geometry";

const addTask = `flex h-11 w-full items-center rounded-lg px-3 text-left text-sm text-ink-secondary hover:bg-surface-active hover:text-ink-primary ${focusRing}`;

/** One column of a board: its name, its cards and a way to add one. The name and "Add task" stay in view. */
export function BoardColumn({
  column,
  view,
  listId,
  track,
  isShown,
  dropIndex,
  isDragging,
  menu,
  form,
  onMove,
  onAdd,
  ...rowActions
}: RowActions & {
  column: BoardColumnData;
  view: TaskView;
  listId: string;
  track: RefObject<HTMLDivElement | null>;
  isShown: boolean;
  dropIndex: number | null;
  isDragging: boolean;
  /** For a column of the user. "No column" has none. */
  menu?: { id: string; actions: MenuAction[] };
  /** Takes the place of the name while the user changes it. */
  form?: ReactNode;
  onMove: (task: StoredTask, target: NeighbourTarget) => void;
  onAdd: (title: string) => void;
}) {
  const { id, name, tasks, total, state } = column;
  const more = usePages(view, listId, { columnId: id });
  const stepActions = useStepActions(tasks, total, onMove);
  const actions = {
    ...rowActions,
    actionsFor: (task: StoredTask) => [...stepActions(task), ...rowActions.actionsFor(task)],
  };
  const headingId = `column-${listId}-${id ?? "none"}`;

  return (
    <section
      aria-labelledby={headingId}
      className="flex w-[min(85vw,18rem)] shrink-0 snap-start flex-col rounded-xl bg-surface-canvas px-2"
    >
      <div className="sticky top-0 z-10 flex min-h-12 items-center gap-2 bg-surface-canvas pl-1">
        <h2 id={headingId} className={form ? "sr-only" : "min-w-0 truncate text-sm font-semibold"}>
          {name}
        </h2>
        {form ? <div className="min-w-0 flex-1">{form}</div> : null}
        {form || !state ? null : (
          <span className="flex-1 text-xs text-ink-secondary tabular-nums">
            {total}
            <span className="sr-only"> open tasks</span>
          </span>
        )}
        {menu && !form ? <ActionMenu id={menu.id} label={`Actions for column ${name}`} actions={menu.actions} /> : null}
      </div>
      {state ? (
        <Droppable
          droppableId={String(id)}
          mode="virtual"
          // The card itself leaves the page when the board scrolls away from it, so a copy is dragged.
          renderClone={({ innerRef, draggableProps, dragHandleProps }, _snapshot, { draggableId }) => {
            const task = view.tasks.get(draggableId);
            return (
              <div
                ref={innerRef}
                {...draggableProps}
                data-lifted
                className={`${boardCard} border-border-hairline ${draggableRow} ${liftedRow}`}
              >
                {task ? <BoardCardContent {...actions} task={task} handle={dragHandleProps} /> : null}
              </div>
            );
          }}
        >
          {(droppable, { isUsingPlaceholder }) => (
            <BoardCards
              {...actions}
              label={`Open tasks in ${name}`}
              tasks={tasks}
              total={total}
              knownCount={knownCount(tasks, state)}
              more={more}
              track={track}
              isShown={isShown}
              droppable={droppable}
              isMakingRoom={isUsingPlaceholder}
              dropIndex={dropIndex}
              isDragging={isDragging}
            />
          )}
        </Droppable>
      ) : (
        <div className="flex-1 animate-pulse space-y-2 motion-reduce:animate-none">
          <p className="sr-only">Loading tasks…</p>
          <div className="h-24 rounded-lg bg-surface-active" />
          <div className="h-24 rounded-lg bg-surface-active" />
        </div>
      )}
      <AddToColumn
        name={name}
        onAdd={(title) => {
          flushSync(() => onAdd(title));
          if (track.current) showCard(track.current, tasks.length);
        }}
      />
    </section>
  );
}

/** Tasks past the loaded pages show too, but others that are not loaded may be between them. */
function knownCount(tasks: StoredTask[], { next }: ColumnState): number {
  const firstPast = next ? tasks.findIndex((task) => compareOpen(task, next) > 0) : -1;
  return firstPast === -1 ? tasks.length : firstPast;
}

function AddToColumn({ name, onAdd }: { name: string; onAdd: (title: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  /** Shows the field or the button, and gives it the focus of the other one, which goes. */
  function toggle(open: boolean) {
    flushSync(() => setIsOpen(open));
    (open ? input : button).current?.focus();
  }

  return (
    <div
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !isOpen) return;
        event.stopPropagation();
        toggle(false);
      }}
      className="sticky bottom-0 z-10 bg-surface-canvas py-1"
    >
      {isOpen ? (
        <QuickAdd ref={input} label={`Add a task to ${name}`} placeholder="Add a task…" onAdd={onAdd} />
      ) : (
        <button ref={button} type="button" onClick={() => toggle(true)} className={addTask}>
          + Add task<span className="sr-only"> to {name}</span>
        </button>
      )}
    </div>
  );
}
