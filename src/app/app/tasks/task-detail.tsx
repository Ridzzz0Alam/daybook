"use client";

import { type KeyboardEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { CloseIcon } from "../shell/icons";
import { focusRing, secondaryButton } from "../shell/styles";
import { fetchTask, NotFoundError } from "./api";
import { receiveDetail } from "./receive";
import { TaskFields } from "./task-fields";
import type { StoredTask } from "./task-state";
import type { TaskView } from "./task-store";
import { useTasks } from "./tasks-provider";

export type OpenTask = (id: string, how: "pushState" | "replaceState") => void;

/** Reads a task's notes and subtasks when it opens, also when the browser has them: another tab may have changed them. */
function useTaskDetail(taskId: string) {
  const { store } = useTasks();
  const [status, setStatus] = useState<"loading" | "ready" | "failed" | "missing">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    store
      .read(
        () => fetchTask(taskId, controller.signal),
        (state, { task, subtasks }) => receiveDetail(state, task, subtasks),
      )
      .then(
        () => setStatus("ready"),
        (error: unknown) => {
          if (controller.signal.aborted) return;
          if (error instanceof NotFoundError) store.remove(taskId);
          setStatus(error instanceof NotFoundError ? "missing" : "failed");
        },
      );
    return () => controller.abort();
  }, [store, taskId, attempt]);

  function retry() {
    setStatus("loading");
    setAttempt(attempt + 1);
  }

  return { status, retry };
}

/** One open task: beside the list on wide screens, and over it on small ones. */
export function TaskDetail({
  taskId,
  view,
  overview,
  tags,
  listScope,
  isCovering,
  onOpen,
  onDelete,
  onClose,
}: {
  taskId: string;
  view: TaskView;
  overview: ListOverview;
  tags: Tag[];
  listScope: string;
  isCovering: boolean;
  onOpen: OpenTask;
  onDelete: (task: StoredTask) => void;
  onClose: () => void;
}) {
  const { status, retry } = useTaskDetail(taskId);
  const closeButton = useRef<HTMLButtonElement>(null);
  /** Saves what is still being typed. False if that did not work. */
  const flushRef = useRef<() => Promise<boolean>>(async () => true);
  const task = view.tasks.get(taskId);
  const isMissing = !task && status !== "loading" && status !== "failed";

  useEffect(() => closeButton.current?.focus(), []);

  async function close() {
    if (await flushRef.current()) onClose();
  }

  // Escape closes the detail from anywhere on the page. Menus, forms and dialogs stop theirs at `document`, where React
  // listens, so this has to be one step further out.
  const closeOnEscape = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.key === "Escape" && !event.defaultPrevented) void close();
  });
  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => closeOnEscape(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <>
      <div
        aria-hidden="true"
        onClick={() => void close()}
        className="fixed inset-0 z-30 hidden bg-black/40 md:max-lg:block"
      />
      <section
        aria-label="Task details"
        role={isCovering ? "dialog" : undefined}
        aria-modal={isCovering ? "true" : undefined}
        className="flex flex-col overflow-y-auto border-border-hairline bg-surface-card px-4 pt-2 pb-4 max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:z-40 max-md:left-0 md:w-96 md:shrink-0 md:border-l"
      >
        <div className="flex justify-end">
          <button
            ref={closeButton}
            type="button"
            aria-label="Close task details"
            onClick={() => void close()}
            className={`flex size-11 items-center justify-center rounded-lg hover:bg-surface-hover ${focusRing}`}
          >
            <CloseIcon />
          </button>
        </div>
        {isMissing ? (
          <div className="space-y-4 py-8 text-center text-sm">
            <p role="alert">This task is no longer available.</p>
            <button type="button" onClick={onClose} className={secondaryButton}>
              Close
            </button>
          </div>
        ) : null}
        {task ? (
          <TaskFields
            task={task}
            view={view}
            overview={overview}
            tags={tags}
            listScope={listScope}
            flushRef={flushRef}
            onOpen={onOpen}
            onDelete={() => onDelete(task)}
          />
        ) : null}
        {status === "failed" ? (
          <div role="alert" className="space-y-3 py-4 text-sm text-danger-ink">
            <p>Could not load task details.</p>
            <button type="button" onClick={retry} className={`${secondaryButton} text-ink-primary`}>
              Try again
            </button>
          </div>
        ) : null}
        {status === "loading" && task?.notes === undefined ? (
          <div className="space-y-3 py-4">
            <p className="sr-only">Loading details…</p>
            {[1, 2, 3].map((line) => (
              <div
                key={line}
                aria-hidden="true"
                className="h-5 animate-pulse rounded-lg bg-surface-active motion-reduce:animate-none"
              />
            ))}
          </div>
        ) : null}
      </section>
    </>
  );
}

/** Enter saves a title. While an input method is choosing characters, Enter belongs to that. */
export const isPlainEnter = (event: KeyboardEvent) => event.key === "Enter" && !event.nativeEvent.isComposing;
