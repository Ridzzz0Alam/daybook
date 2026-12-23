"use client";

import { useState } from "react";
import type { List, ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { ChevronIcon } from "../shell/icons";
import { insetFocusRing } from "../shell/styles";
import { Failures } from "./failures";
import { ListHeader } from "./list-header";
import { MoveTaskDialog } from "./move-task-dialog";
import { OpenTaskRows } from "./open-task-rows";
import { QuickAdd } from "./quick-add";
import type { ListSnapshot } from "./receive";
import { TaskDetail } from "./task-detail";
import { TaskRows } from "./task-rows";
import { completedTasks, openTasks, type StoredTask } from "./task-state";
import { useTaskView } from "./tasks-provider";
import { useOpenTask } from "./use-open-task";
import { usePages } from "./use-pages";
import { useStepActions } from "./use-step-actions";
import { useTaskChanges } from "./use-task-changes";

/** The page of a list: its tasks, and the open task beside them (over them on small screens). */
export function ListTasks({
  list,
  overview,
  tags,
  snapshot,
}: {
  list: List;
  overview: ListOverview;
  tags: Tag[];
  snapshot: ListSnapshot;
}) {
  const view = useTaskView(snapshot);
  const scope = `list:${list.id}`;
  const changes = useTaskChanges(scope);
  const morePages = { open: usePages(view, list.id, "open"), completed: usePages(view, list.id, "completed") };
  const [showCompleted, setShowCompleted] = useState(false);
  const [moving, setMoving] = useState<StoredTask | null>(null);
  const { root, heading, openId, isCovered, openTask, openRow, closeTask, leaveRow, remove } = useOpenTask(view, scope);

  const open = openTasks(view, list.id);
  const completed = completedTasks(view, list.id);
  const counts = view.lists.get(list.id);
  const openCount = morePages.open.status === "end" ? open.length : (counts?.openCount ?? 0);
  const completedCount = morePages.completed.status === "end" ? completed.length : (counts?.completedCount ?? 0);

  const stepActions = useStepActions(open, openCount, changes.moveTask);

  const rowsWith = (task: StoredTask) => (task.completedAt ? completed : open);

  const rowProps = {
    tags,
    openId,
    actionsFor: (task: StoredTask) => [
      ...(task.completedAt ? [] : stepActions(task)),
      { label: "Move to list…", onSelect: () => setMoving(task) },
      { label: "Delete", onSelect: () => remove(task, rowsWith(task)) },
    ],
    onToggle: (task: StoredTask, done: boolean) =>
      leaveRow(task, rowsWith(task), "checkbox", () => changes.setCompleted(task, done)),
    onOpen: openRow,
  };

  return (
    <div ref={root} className="flex h-[calc(100dvh-3.5rem)] lg:h-full">
      <div inert={isCovered} className="mx-auto flex max-w-3xl min-w-0 flex-1 flex-col px-4 pt-4 sm:px-6">
        <ListHeader list={list} folders={overview.folders} headingRef={heading} />
        <div className="mt-3 mb-2">
          <QuickAdd
            label="Add a task"
            placeholder="Add a task… Press Enter to save"
            onAdd={(title) => changes.addTask(list.id, title)}
          />
          <Failures failures={view.failures} scope={scope} />
        </div>
        {open.length === 0 && openCount === 0 ? (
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
          tags={tags}
          listScope={scope}
          isCovering={isCovered}
          onOpen={openTask}
          onDelete={(task) => remove(task, rowsWith(task))}
          onClose={closeTask}
        />
      ) : null}
      {moving ? (
        <MoveTaskDialog
          task={moving}
          overview={overview}
          onMove={(target) =>
            leaveRow(moving, rowsWith(moving), "title", () => {
              setMoving(null);
              void changes.moveToList(moving, target);
            })
          }
          onClose={() => setMoving(null)}
        />
      ) : null}
    </div>
  );
}
