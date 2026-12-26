"use client";

import { type KeyboardEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import type { LocalDate } from "@/lib/dates/local-date";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { CloseIcon } from "../../shell/icons";
import { focusRing, secondaryButton } from "../../shell/styles";
import { fetchTask, NotFoundError } from "../store/api";
import { LaterNotice } from "../../repeats/later-notice";
import { receiveDetail } from "../store/receive";
import { knownRepeat, occurrenceOf } from "../store/repeat-state";
import { TaskFields } from "./task-fields";
import type { StoredTask } from "../store/task-state";
import type { TaskStore, TaskView } from "../store/task-store";
import { useTasks } from "../store/tasks-provider";

type DetailStatus = "loading" | "ready" | "failed" | "missing";

function readDetail(store: TaskStore, taskId: string, onStatus: (status: DetailStatus) => void): () => void {
  const controller = new AbortController();
  store.read(() => fetchTask(taskId, controller.signal), receiveDetail).then(
    () => onStatus("ready"),
    (error: unknown) => {
      if (controller.signal.aborted) return;
      if (error instanceof NotFoundError) store.remove(taskId);
      onStatus(error instanceof NotFoundError ? "missing" : "failed");
    },
  );
  return () => controller.abort();
}

export type OpenTask = (id: string, how: "pushState" | "replaceState") => void;

/**
 * Reads a task's notes, subtasks and repeat when it opens, also when the browser has them: another tab may have changed
 * them. And once more if the task moved to another occurrence elsewhere, so that its repeat is not known any more.
 */
function useTaskDetail(taskId: string, task: StoredTask | undefined) {
  const { store } = useTasks();
  const [status, setStatus] = useState<DetailStatus>("loading");
  const [attempt, setAttempt] = useState(0);
  const isOutdated = status === "ready" && task !== undefined && knownRepeat(task) === undefined;

  useEffect(() => readDetail(store, taskId, setStatus), [store, taskId, attempt]);
  useEffect(() => (isOutdated ? readDetail(store, taskId, setStatus) : undefined), [store, taskId, isOutdated]);

  function retry() {
    setStatus("loading");
    setAttempt(attempt + 1);
  }

  return { status, retry };
}

const savedCopyOf = ({ repeatOf, occurrenceDate }: StoredTask, { tasks }: TaskView): StoredTask | undefined =>
  occurrenceDate === null
    ? undefined
    : [...tasks.values()].find((task) => task.repeatOf === repeatOf && task.occurrenceDate === occurrenceDate);

/** One open task: beside the list on wide screens, and over it on small ones. */
export function TaskDetail({
  taskId,
  on,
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
  /** The original date of a later occurrence, or `null` for the current one. */
  on: LocalDate | null;
  view: TaskView;
  overview: ListOverview;
  tags: Tag[];
  listScope: string;
  isCovering: boolean;
  onOpen: OpenTask;
  onDelete: (task: StoredTask) => void;
  onClose: () => void;
}) {
  const task = view.tasks.get(taskId);
  const { status, retry } = useTaskDetail(taskId, task);
  const closeButton = useRef<HTMLButtonElement>(null);
  /** Saves what is still being typed. False if that did not work. */
  const flushRef = useRef<() => Promise<boolean>>(async () => true);
  /** With the dates of the occurrence that is open. The rule may still be on its way. */
  const shown = task && occurrenceOf(task, on);
  const isDateGone = task !== undefined && !shown && status === "ready" && knownRepeat(task) !== undefined;

  // A completed occurrence that was not saved yet gets another id then.
  const [unsaved, setUnsaved] = useState<StoredTask | null>(null);
  if (task?.isUnsaved && task !== unsaved) setUnsaved(task);
  const saved = !task && unsaved ? savedCopyOf(unsaved, view)?.id : undefined;
  const isMissing = !task && !saved && status !== "loading" && status !== "failed";
  const openSaved = useEffectEvent((id: string) => onOpen(id, "replaceState"));
  useEffect(() => {
    if (saved) openSaved(saved);
  }, [saved]);

  useEffect(() => closeButton.current?.focus(), []);
  useEffect(() => {
    // The fields are gone, and perhaps the focus with them.
    if (isDateGone && document.activeElement === document.body) closeButton.current?.focus();
  }, [isDateGone]);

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
        {task && on ? (
          <LaterNotice task={task} isGone={isDateGone} onOpen={() => onOpen(taskId, "replaceState")} />
        ) : null}
        {task && shown ? (
          <TaskFields
            task={shown}
            view={view}
            overview={overview}
            tags={tags}
            listScope={listScope}
            flushRef={flushRef}
            onOpen={onOpen}
            onDelete={() => onDelete(shown)}
            onFocusLost={() => closeButton.current?.focus()}
            // This may be closed by the time that is saved.
            onSplit={(newId) => closeButton.current && onOpen(newId, "replaceState")}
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
        {!isMissing && !isDateGone && status !== "failed" && (!shown || (status === "loading" && shown.notes === undefined)) ? (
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
