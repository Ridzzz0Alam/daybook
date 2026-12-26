"use client";

import { useState } from "react";
import type { List, ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import { Board } from "../../board/board";
import { MoveToColumnDialog } from "../../board/move-to-column-dialog";
import { useListView } from "../../board/use-list-view";
import { ViewToggle } from "../../board/view-toggle";
import { useDatePicker } from "../../dates/use-date-picker";
import { useDeleteDialog } from "../../repeats/use-delete-dialog";
import { useRepeatDialog } from "../../repeats/use-repeat-dialog";
import { ChevronIcon } from "../../shell/icons";
import { insetFocusRing } from "../../shell/styles";
import { Failures } from "../failures";
import { ListHeader } from "./list-header";
import { MoveTaskDialog } from "../move-task-dialog";
import { OpenTaskRows } from "./open-task-rows";
import { QuickAdd } from "./quick-add";
import type { Snapshot } from "../store/receive";
import { TaskDetail } from "../detail/task-detail";
import { TaskRows } from "./task-rows";
import { columnTasks, completedTasks, openTasks, type StoredTask } from "../store/task-state";
import { useFromCopy, useTaskView } from "../store/tasks-provider";
import { useOpenTask } from "../detail/use-open-task";
import { usePages } from "../store/use-pages";
import { useStepActions } from "./use-step-actions";
import { useTaskChanges } from "../actions/use-task-changes";

/** The page of a list: its tasks, and the open task beside them (over them on small screens). */
export function ListTasks(props: {
  list: List;
  overview: ListOverview;
  tags: Tag[];
  snapshot: Snapshot;
}) {
  const { list, overview, tags, snapshot } = useFromCopy(props);
  const view = useTaskView(snapshot);
  const scope = `list:${list.id}`;
  const changes = useTaskChanges(scope);
  const { dateActions, datePicker } = useDatePicker(changes);
  const morePages = { open: usePages(view, list.id, "open"), completed: usePages(view, list.id, "completed") };
  const [showCompleted, setShowCompleted] = useState(false);
  const [moving, setMoving] = useState<{ task: StoredTask; to: "list" | "column" } | null>(null);
  const [listView, setListView] = useListView(list, scope);
  const isBoard = listView === "board";
  const columns = overview.columns.filter(({ listId }) => listId === list.id);
  const page = useOpenTask(view, scope);
  const { root, heading, openId, openOn, openKey, isCovered, openTask, openRow, closeTask, leaveRow, passRow, remove } = page;

  const open = openTasks(view, list.id);
  const completed = completedTasks(view, list.id);
  const counts = view.lists.get(list.id);
  const openCount = morePages.open.status === "end" ? open.length : (counts?.openCount ?? 0);
  const completedCount = morePages.completed.status === "end" ? completed.length : (counts?.completedCount ?? 0);

  const stepActions = useStepActions(open, openCount, changes.moveTask);

  /** The rows or cards among which a task is shown. */
  const rowsWith = (task: StoredTask) => {
    if (task.completedAt) return completed;
    return isBoard ? columnTasks(view, list.id, task.columnId) : open;
  };

  const { repeatActions, repeatDialog } = useRepeatDialog(changes, {
    onSkip: (task) => passRow(task, rowsWith(task), "menu", () => changes.skipOccurrence(task)),
  });

  const { deleteAction, askDelete, deleteDialog } = useDeleteDialog(changes, {
    onPass: (task, change) => passRow(task, rowsWith(task), "menu", change),
    onDelete: (task) => remove(task, rowsWith(task)),
  });

  const rowProps = {
    tags,
    openId,
    actionsFor: (task: StoredTask) => [
      // A board adds these itself: there they are about the column.
      ...(task.completedAt || isBoard ? [] : stepActions(task)),
      ...dateActions(task),
      ...repeatActions(task),
      ...(task.completedAt || columns.length === 0
        ? []
        : [{ label: "Move to column…", onSelect: () => setMoving({ task, to: "column" }) }]),
      { label: "Move to list…", onSelect: () => setMoving({ task, to: "list" }) },
      deleteAction(task),
    ],
    onToggle: (task: StoredTask, done: boolean) => {
      if (done && isRepeating(task)) {
        // It stays where it is, with its next date, unless this was the last one.
        passRow(task, rowsWith(task), "checkbox", () => changes.completeOccurrence(task));
      } else leaveRow(task, rowsWith(task), "checkbox", () => void changes.setCompleted(task, done));
    },
    onOpen: openRow,
  };

  return (
    <div ref={root} className="flex h-[calc(100dvh-3.5rem)] lg:h-full">
      <div inert={isCovered} className={`mx-auto flex min-w-0 flex-1 flex-col px-4 pt-4 sm:px-6 ${isBoard ? "" : "max-w-3xl"}`}>
        <ListHeader list={list} folders={overview.folders} headingRef={heading}>
          <ViewToggle view={listView} onChange={setListView} />
        </ListHeader>
        <div className="mt-3 mb-2">
          {isBoard ? null : (
            <QuickAdd
              label="Add a task"
              placeholder="Add a task… Press Enter to save"
              findsDates
              onAdd={(text, date) => changes.addTask(list.id, text, date)}
            />
          )}
          <Failures failures={view.failures} scope={scope} />
        </div>
        {isBoard ? (
          <Board
            {...rowProps}
            listId={list.id}
            columns={columns}
            view={view}
            changes={changes}
            className={showCompleted && completedCount > 0 ? "max-md:hidden" : ""}
          />
        ) : open.length === 0 && openCount === 0 ? (
          <div className={`min-h-0 flex-1 py-16 text-center text-sm ${showCompleted ? "max-md:hidden" : ""}`}>
            <p>{completedCount > 0 ? "All caught up." : "No tasks yet."}</p>
            <p className="mt-1 text-ink-secondary">
              {completedCount > 0
                ? "Add another task above, or open Completed below."
                : "Type a title above and press Enter to add your first task."}
            </p>
          </div>
        ) : (
          <OpenTaskRows
            {...rowProps}
            onMove={changes.moveTask}
            tasks={open}
            total={openCount}
            more={morePages.open}
            className={showCompleted && completedCount > 0 ? "max-md:hidden" : ""}
          />
        )}
        {completedCount > 0 ? (
          <section
            aria-label="Completed tasks"
            className={`flex min-h-0 flex-col border-t border-border-hairline ${showCompleted ? "flex-1" : ""}`}
          >
            <h2>
              <button
                type="button"
                aria-expanded={showCompleted}
                onClick={() => setShowCompleted(!showCompleted)}
                className={`flex h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium hover:bg-surface-hover ${insetFocusRing}`}
              >
                <ChevronIcon open={showCompleted} />
                Completed ({completedCount})
              </button>
            </h2>
            {showCompleted ? (
              <TaskRows
                {...rowProps}
                label="Completed tasks"
                tasks={completed}
                total={completedCount}
                more={morePages.completed}
                className=""
              />
            ) : null}
          </section>
        ) : null}
      </div>
      {openId ? (
        <TaskDetail
          key={openKey}
          taskId={openId}
          on={openOn}
          view={view}
          overview={overview}
          tags={tags}
          listScope={scope}
          isCovering={isCovered}
          onOpen={openTask}
          onDelete={askDelete}
          onClose={closeTask}
        />
      ) : null}
      {datePicker}
      {repeatDialog}
      {deleteDialog}
      {moving?.to === "column" ? (
        <MoveToColumnDialog
          task={moving.task}
          columns={columns}
          onMove={(column) => {
            const change = () => {
              setMoving(null);
              void changes.moveToColumn(moving.task, column);
            };
            if (isBoard) leaveRow(moving.task, rowsWith(moving.task), "title", change);
            else change();
          }}
          onClose={() => setMoving(null)}
        />
      ) : null}
      {moving?.to === "list" ? (
        <MoveTaskDialog
          task={moving.task}
          overview={overview}
          onMove={(target) =>
            leaveRow(moving.task, rowsWith(moving.task), "title", () => {
              setMoving(null);
              void changes.moveToList(moving.task, target);
            })
          }
          onClose={() => setMoving(null)}
        />
      ) : null}
    </div>
  );
}
