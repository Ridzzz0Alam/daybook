"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { secondaryButton } from "../shell/styles";
import { changeAddress } from "../tasks/address";
import { useDatePicker } from "../dates/use-date-picker";
import { Failures } from "../tasks/failures";
import { MoveTaskDialog } from "../tasks/move-task-dialog";
import { TaskDetail } from "../tasks/task-detail";
import { findListIn } from "../tasks/task-parts";
import { TaskRows } from "../tasks/task-rows";
import type { StoredTask } from "../tasks/task-state";
import { useKnownTasks } from "../tasks/tasks-provider";
import { useOpenTask } from "../tasks/use-open-task";
import { useTaskChanges } from "../tasks/use-task-changes";
import { SearchForm } from "./search-form";
import { RowsSkeleton, SearchFrame } from "./search-frame";
import { useSearch } from "./use-search";

const SCOPE = "search";

/** The search page: the field, what it finds in every list, and the open task beside that (over it on small screens). */
export function SearchView({ overview, tags, version }: { overview: ListOverview; tags: Tag[]; version: string }) {
  const view = useKnownTasks();
  const query = (useSearchParams().get("q") ?? "").trim();
  const { status, matches, more, again } = useSearch(query, version);
  const changes = useTaskChanges(SCOPE);
  const { dateActions, datePicker } = useDatePicker(changes);
  const [moving, setMoving] = useState<StoredTask | null>(null);

  // A deleted task is not in the store, and is again after an undo. So it comes back to its place here by itself.
  const found = [...matches.keys()].flatMap((id) => view.tasks.get(id) ?? []);
  const { root, heading, openId, isCovered, openTask, openRow, closeTask, remove } = useOpenTask(view, SCOPE);

  const contextOf = (task: StoredTask) =>
    [
      task.parentId && (task.parentTitle ? `Subtask of ${task.parentTitle}` : "Subtask"),
      findListIn(overview, task.listId)?.name,
      matches.get(task.id) === "notes" && "Matched in notes",
    ]
      .filter(Boolean)
      .join(" · ");

  const isEmpty = status === "ready" && found.length === 0 && more.status === "end";
  const message = {
    idle: "",
    failed: "",
    loading: "Searching…",
    ready: isEmpty ? `No tasks match “${query}”.` : `Showing results for “${query}”.`,
  }[status];

  return (
    <div ref={root} className="flex h-[calc(100dvh-3.5rem)] lg:h-full">
      <SearchFrame inert={isCovered} headingRef={heading}>
        <SearchForm
          query={query}
          onSearch={(next, how) => {
            if (next !== query) changeAddress("q", next, how === "typed" ? "replaceState" : "pushState");
            else if (how === "submitted") again();
          }}
        />
        <Failures failures={view.failures} scope={SCOPE} />
        <p
          role="status"
          className={`text-sm break-words ${isEmpty ? "pt-16 text-center" : message ? "py-3 text-ink-secondary" : ""}`}
        >
          {message}
        </p>
        {isEmpty ? (
          <p className="mt-1 text-center text-sm text-ink-secondary">Try fewer words or the start of a word.</p>
        ) : null}
        {query === "" ? (
          <p className="py-16 text-center text-sm text-ink-secondary">
            Type a word or phrase to search across all your lists and notes.
          </p>
        ) : null}
        {status === "loading" ? <RowsSkeleton /> : null}
        {status === "failed" ? (
          <div role="alert" className="flex flex-wrap items-center justify-center gap-3 py-16 text-sm text-danger-ink">
            Could not search right now. Please try again.
            <button type="button" onClick={again} className={`${secondaryButton} text-ink-primary`}>
              Try again
            </button>
          </div>
        ) : null}
        {status === "ready" && !isEmpty ? (
          <TaskRows
            key={query}
            label="Search results"
            tasks={found}
            total={more.status === "end" ? found.length : -1}
            more={more}
            className=""
            tags={tags}
            openId={openId}
            contextOf={contextOf}
            actionsFor={(task) => [
              ...dateActions(task),
              ...(task.parentId ? [] : [{ label: "Move to list…", onSelect: () => setMoving(task) }]),
              { label: "Delete", onSelect: () => remove(task, found) },
            ]}
            onToggle={changes.setCompleted}
            onOpen={openRow}
          />
        ) : null}
      </SearchFrame>
      {openId ? (
        <TaskDetail
          key={openId}
          taskId={openId}
          view={view}
          overview={overview}
          tags={tags}
          listScope={SCOPE}
          isCovering={isCovered}
          onOpen={openTask}
          onDelete={(task) => remove(task, found)}
          onClose={closeTask}
        />
      ) : null}
      {datePicker}
      {moving ? (
        <MoveTaskDialog
          task={moving}
          overview={overview}
          onMove={(target) => {
            setMoving(null);
            void changes.moveToList(moving, target);
          }}
          onClose={() => setMoving(null)}
        />
      ) : null}
    </div>
  );
}
