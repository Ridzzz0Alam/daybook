"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { List, ListOverview } from "@/modules/lists/domain/lists";
import { Board } from "../board/board";
import { MoveToColumnDialog } from "../board/move-to-column-dialog";
import { useListView } from "../board/use-list-view";
import { ViewToggle } from "../board/view-toggle";
import { useCover } from "../shell/app-shell";
import { ChevronIcon } from "../shell/icons";
import { insetFocusRing } from "../shell/styles";
import { useDelete } from "../trash/use-delete";
import { Failures } from "./failures";
import { ListHeader } from "./list-header";
import { MoveTaskDialog } from "./move-task-dialog";
import { OpenTaskRows } from "./open-task-rows";
import { QuickAdd } from "./quick-add";
import type { BoardSnapshot, ListSnapshot } from "./receive";
import { type OpenTask, TaskDetail } from "./task-detail";
import { TaskRows } from "./task-rows";
import { columnTasks, completedTasks, openTasks, type StoredTask } from "./task-state";
import { useTaskView } from "./tasks-provider";
import { usePages } from "./use-pages";
import { useStepActions } from "./use-step-actions";
import { useTaskChanges } from "./use-task-changes";

const TASK_PARAM = "task";

/** The parts of a row that can take the focus. */
const CONTROLS = { checkbox: "input", title: ":scope > button" };
type Control = keyof typeof CONTROLS;

/** The open task is in the address, so that Back closes it and a reload keeps it. The page itself does not load again. */
function showTask(id: string | null, how: "pushState" | "replaceState") {
  const query = new URLSearchParams(window.location.search);
  if (id) query.set(TASK_PARAM, id);
  else query.delete(TASK_PARAM);
  window.history[how](null, "", query.size > 0 ? `?${query}` : window.location.pathname);
}

/** The page of a list: its tasks, and the open task beside them (over them on small screens). */
export function ListTasks({
  list,
  overview,
  snapshot,
}: {
  list: List;
  overview: ListOverview;
  snapshot: ListSnapshot | BoardSnapshot;
}) {
  const view = useTaskView(snapshot);
  const scope = `list:${list.id}`;
  const changes = useTaskChanges(scope);
  const morePages = { open: usePages(view, list.id, "open"), completed: usePages(view, list.id, "completed") };
  const [showCompleted, setShowCompleted] = useState(false);
  const [moving, setMoving] = useState<{ task: StoredTask; to: "list" | "column" } | null>(null);
  const [listView, setListView] = useListView(list, scope);
  const isBoard = listView === "board";
  const columns = overview.columns.filter(({ listId }) => listId === list.id);
  const { deleteTask } = useDelete();
  // The address follows a moment later. Until then the detail must not say that the task is gone.
  const [closedId, setClosedId] = useState<string | null>(null);
  const taskParam = useSearchParams().get(TASK_PARAM);
  const openId = taskParam === closedId ? null : taskParam;
  const isCovered = useCover(openId !== null);

  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastOpenId = useRef(openId);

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

  function focusRow(id: string | undefined, control: Control) {
    const row = id ? root.current?.querySelector(`[data-task="${CSS.escape(id)}"]`) : null;
    (row?.querySelector<HTMLElement>(CONTROLS[control]) ?? heading.current)?.focus();
  }

  // Closing the task detail takes the focus with it. It goes back to the row of the task.
  useEffect(() => {
    const lastId = lastOpenId.current;
    lastOpenId.current = openId;
    if (openId || !lastId || document.activeElement !== document.body) return;
    focusRow(view.tasks.get(lastId)?.parentId ?? lastId, "title");
  }, [openId, view.tasks]);

  const openTask: OpenTask = (id, how) => {
    setClosedId(null);
    showTask(id, how);
  };

  /** Deletes a task from its row or from its detail, which closes if it shows the task or a subtask of it. */
  function remove(task: StoredTask) {
    const closes = openId !== null && (openId === task.id || view.tasks.get(openId)?.parentId === task.id);
    const change = () => {
      if (closes) setClosedId(openId);
      void deleteTask(task, scope);
    };
    if (task.parentId) {
      flushSync(change);
      focusRow(task.parentId, "title");
    } else leaveRow(task, "title", change);
    if (closes) showTask(null, "replaceState");
  }

  /** Makes a change that takes a row away, and moves the focus to the one next to it. */
  function leaveRow(task: StoredTask, control: Control, change: () => void) {
    const rows = rowsWith(task);
    const index = rows.findIndex(({ id }) => id === task.id);
    const neighbour = rows[index + 1] ?? rows[index - 1];
    flushSync(change);
    focusRow(neighbour?.id, control);
  }

  const rowProps = {
    openId,
    actionsFor: (task: StoredTask) => [
      // A board adds these itself: there they are about the column.
      ...(task.completedAt || isBoard ? [] : stepActions(task)),
      ...(task.completedAt || columns.length === 0
        ? []
        : [{ label: "Move to column…", onSelect: () => setMoving({ task, to: "column" }) }]),
      { label: "Move to list…", onSelect: () => setMoving({ task, to: "list" }) },
      { label: "Delete", onSelect: () => remove(task) },
    ],
    onToggle: (task: StoredTask, done: boolean) => leaveRow(task, "checkbox", () => changes.setCompleted(task, done)),
    onOpen: (task: StoredTask) => openTask(task.id, openId ? "replaceState" : "pushState"),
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
              onAdd={(title) => changes.addTask(list.id, title)}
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
          key={openId}
          taskId={openId}
          view={view}
          overview={overview}
          listScope={scope}
          isCovering={isCovered}
          onOpen={openTask}
          onDelete={remove}
          onClose={() => showTask(null, "replaceState")}
        />
      ) : null}
      {moving?.to === "column" ? (
        <MoveToColumnDialog
          task={moving.task}
          columns={columns}
          onMove={(column) => {
            const change = () => {
              setMoving(null);
              void changes.moveToColumn(moving.task, column);
            };
            if (isBoard) leaveRow(moving.task, "title", change);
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
            leaveRow(moving.task, "title", () => {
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
