"use client";

import { useRef } from "react";
import { uuidv7 } from "@/lib/ids/uuidv7";
import type { Column } from "@/modules/lists/domain/lists";
import { useActions } from "../tasks/store/tasks-provider";
import { Dialog } from "../shell/dialog";
import { NameForm } from "../shell/name-form";
import { stepTarget } from "../shell/neighbours";
import { focusRing } from "../shell/styles";
import { useChanges } from "../shell/use-changes";
import type { RowActions } from "../tasks/rows/task-row";
import { type ColumnState, columnTasks, compareOpen, type StoredTask } from "../tasks/store/task-state";
import type { TaskView } from "../tasks/store/task-store";
import type { TaskChanges } from "../tasks/actions/use-task-changes";
import { BoardColumn } from "./board-column";
import { type BoardColumnData, BoardDrag } from "./board-drag";
import { useShownColumns } from "./use-shown-columns";

/** The first column. It has the tasks that are in none of the user's. */
export const NO_COLUMN = { id: null, name: "No column" };

/**
 * A list as a board. All columns share one scrolling area, in both directions, because the drag library does not know
 * scrolling areas inside another one.
 */
export function Board({
  listId,
  columns,
  view,
  changes,
  className,
  ...rowActions
}: RowActions & {
  listId: string;
  columns: Column[];
  view: TaskView;
  changes: TaskChanges;
  className: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const isShown = useShownColumns(track);
  const addId = `add-column-${listId}`;
  const { editing, error, busy, open, close, run } = useChanges("lists", addId);
  const actions = useActions();
  const menuIdOf = (id: string) => `column-actions-${id}`;
  const columnIds = columns.map(({ id }) => id);
  const deleting = editing?.kind === "delete-column" ? columns.find(({ id }) => id === editing.id) : undefined;

  const all = [NO_COLUMN, ...columns].map(({ id, name }): BoardColumnData => {
    const state = view.lists.get(listId)?.columns?.get(id);
    const tasks = state ? columnTasks(view, listId, id) : [];
    return {
      id,
      name,
      tasks,
      total: state?.next === null ? tasks.length : (state?.count ?? 0),
      knownCount: state ? knownCount(tasks, state) : 0,
      state,
    };
  });

  const menuFor = ({ id, name }: Column) => ({
    id: menuIdOf(id),
    actions: [
      { label: "Rename column", onSelect: () => open({ kind: "rename", id }) },
      ...(["left", "right"] as const).map((side) => {
        const target = stepTarget(columnIds, id, side === "left" ? "up" : "down");
        return {
          label: `Move ${side}`,
          disabled: !target,
          onSelect: () => {
            if (!target) return;
            const place = columnIds.indexOf(id) + (side === "left" ? 0 : 2);
            run(() => actions.changeColumnPlace({ id, target }), {
              announce: `Moved column ${name} ${side}, to place ${place} of ${columns.length}.`,
              focusId: menuIdOf(id),
            });
          },
        };
      }),
      { label: "Delete column", onSelect: () => open({ kind: "delete-column", id }) },
    ],
  });

  return (
    <>
      {error && !editing ? (
        <p role="alert" className="mb-2 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          {error}
        </p>
      ) : null}
      <BoardDrag columns={all} track={track} onMove={changes.moveTask}>
        {(shownColumns, { isDragging, place, liftedId }) => (
          <div
            ref={track}
            data-board
            // Snapping to a column would work against a card that scrolls the board.
            className={`min-h-0 flex-1 scroll-pt-12 scroll-pb-14 overflow-auto ${isDragging ? "" : "max-sm:snap-x max-sm:snap-mandatory"} ${className}`}
          >
            <div className="flex min-h-full w-max gap-4">
              {shownColumns.map((column, index) => {
                const own = columns.find(({ id }) => id === column.id);
                return (
                  <BoardColumn
                    key={column.id ?? "none"}
                    {...rowActions}
                    column={column}
                    view={view}
                    listId={listId}
                    track={track}
                    isShown={isShown(index)}
                    isDragging={isDragging}
                    liftedId={liftedId}
                    dropIndex={place?.columnId === column.id ? place.index : null}
                    menu={own && menuFor(own)}
                    form={
                      own && editing?.kind === "rename" && editing.id === own.id ? (
                        <NameForm
                          label="Column name"
                          initialName={own.name}
                          error={error}
                          busy={busy}
                          onSave={(name) =>
                            run(() => actions.changeColumnName({ id: own.id, name }), {
                              announce: "Renamed.",
                              focusId: menuIdOf(own.id),
                            })
                          }
                          onCancel={() => close(menuIdOf(own.id))}
                        />
                      ) : undefined
                    }
                    onMove={changes.moveTask}
                    onAdd={(text, date) => changes.addTask(listId, text, date, { columnId: column.id })}
                  />
                );
              })}
              <div className="w-[min(85vw,18rem)] shrink-0 snap-start">
                {editing?.kind === "new-column" ? (
                  <NameForm
                    label="Column name"
                    error={error}
                    busy={busy}
                    onSave={(name) =>
                      run(() => actions.addColumn({ id: editing.id, listId, name }), {
                        announce: `Added column ${name.trim()}.`,
                        focusId: addId,
                      })
                    }
                    onCancel={() => close(addId)}
                  />
                ) : (
                  <button
                    id={addId}
                    type="button"
                    onClick={() => open({ kind: "new-column", id: uuidv7() })}
                    className={`sticky top-0 flex h-12 w-full items-center rounded-xl border border-dashed border-border-control px-3 text-left text-sm hover:bg-surface-hover ${focusRing} focus-visible:-outline-offset-2`}
                  >
                    + Add column
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </BoardDrag>
      {deleting ? (
        <Dialog
          title={`Delete column “${deleting.name}”?`}
          action="Delete column"
          danger
          busy={busy}
          error={error}
          onConfirm={() =>
            run(() => actions.removeColumn({ id: deleting.id }), {
              announce: `Deleted column ${deleting.name}.`,
              focusId: addId,
            })
          }
          onClose={() => close(menuIdOf(deleting.id))}
        >
          Its tasks will be kept and moved to No column.
        </Dialog>
      ) : null}
    </>
  );
}

/** Tasks past the loaded pages show too, but others that are not loaded may be between them. */
function knownCount(tasks: StoredTask[], { next }: ColumnState): number {
  const firstPast = next ? tasks.findIndex((task) => compareOpen(task, next) > 0) : -1;
  return firstPast === -1 ? tasks.length : firstPast;
}
