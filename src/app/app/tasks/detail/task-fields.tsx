"use client";

import { type RefObject, useEffect, useId, useRef } from "react";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { isRepeating, type Priority } from "@/modules/tasks/domain/tasks";
import { isNotes, isTitle } from "@/modules/tasks/domain/text-rules";
import { ColumnOptions, columnFrom, columnValue } from "../../board/move-to-column-dialog";
import { DueField } from "../../dates/due-field";
import { RepeatField } from "../../repeats/repeat-field";
import { keepFocus } from "../../shell/keep-focus";
import { focusRing, secondaryButton } from "../../shell/styles";
import { EarlierNotes } from "../../sync/notes/earlier-notes";
import { TagPicker } from "../../tags/tag-picker";
import { Failures } from "../failures";
import { QuickAdd } from "../rows/quick-add";
import { Subtasks } from "./subtasks";
import { isPlainEnter, type OpenTask } from "./task-detail";
import { CompleteCheckbox, findListIn, ListOptions, PRIORITY_NAMES } from "../task-parts";
import type { StoredTask } from "../store/task-state";
import type { TaskView } from "../store/task-store";
import { useTasks } from "../store/tasks-provider";
import { TITLE_ERROR_MESSAGE } from "../title-field";
import { useSavedText } from "./use-saved-text";
import { useTaskChanges } from "../actions/use-task-changes";

const AUTOSAVE_MS = 1_000;

const select = `h-11 min-w-0 flex-1 rounded-lg border border-border-control bg-surface-card px-3 text-sm lg:h-10 ${focusRing}`;
const row = "flex items-center gap-3";
const rowLabel = "w-16 shrink-0 text-sm text-ink-secondary";
const textBox = (error: string | null) =>
  `w-full rounded-lg border bg-surface-card px-3 py-2 text-base placeholder:text-ink-muted ${focusRing} ${error ? "border-danger-border" : "border-border-control"}`;

function FieldError({ id, message, onRetry }: { id: string; message: string | null; onRetry?: () => void }) {
  if (!message) return null;
  return (
    <div id={id} role="alert" className="mt-1 flex flex-wrap items-center gap-2 text-sm text-danger-ink">
      {message}
      {onRetry ? (
        <button type="button" onClick={onRetry} className={`${secondaryButton} text-ink-primary`}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

/** Everything about a task that can be changed. Notes and subtasks show once they are loaded. */
export function TaskFields({
  task,
  view,
  overview,
  tags,
  listScope,
  flushRef,
  onOpen,
  onDelete,
  onFocusLost,
  onSplit,
}: {
  /** With the dates of the occurrence that is open. */
  task: StoredTask;
  view: TaskView;
  overview: ListOverview;
  tags: Tag[];
  listScope: string;
  flushRef: RefObject<() => Promise<boolean>>;
  onOpen: OpenTask;
  onDelete: () => void;
  /** What had the focus is gone. */
  onFocusLost: () => void;
  /** The occurrence that is open belongs to a new task now. */
  onSplit: (newId: string) => void;
}) {
  const { store } = useTasks();
  // Not fixed names: the page of another list may still be in the document, hidden, with a task open.
  const id = useId();
  const notesField = useRef<HTMLTextAreaElement>(null);
  const scope = `task:${task.id}`;
  const changes = useTaskChanges(scope);
  const { parentId } = task;
  const columns = overview.columns.filter(({ listId }) => listId === task.listId);

  const shared = {
    taskId: task.id,
    onUnsaved: () =>
      store.fail({ scope: listScope, message: `Could not save “${task.title}”. Open it to try again.` }),
  };
  const title = useSavedText({
    ...shared,
    name: "title",
    clean: (text) => text.trim(),
    isValid: isTitle,
    invalidMessage: TITLE_ERROR_MESSAGE,
  });
  const notes = useSavedText({
    ...shared,
    name: "notes",
    clean: (text) => text,
    isValid: isNotes,
    invalidMessage: "Notes must be at most 20,000 characters.",
    autosaveMs: AUTOSAVE_MS,
  });

  // One message for both fields: "Saved." only once neither has text that is not saved.
  const fields = [title, notes];
  const isSaved = fields.every(({ draft }) => draft === undefined) && fields.some(({ phase }) => phase === "saved");
  const status = fields.some(({ phase }) => phase === "saving") ? "Saving…" : isSaved ? "Saved." : "";

  useEffect(() => {
    flushRef.current = async () => (await Promise.all([title.flush(), notes.flush()])).every(Boolean);
  });

  const canRetry = (value: string | undefined, isValid: (value: string) => boolean) =>
    value !== undefined && isValid(value);

  function complete(completed: boolean) {
    if (completed && isRepeating(task)) keepFocus(() => changes.completeOccurrence(task), onFocusLost);
    else void changes.setCompleted(task, completed);
  }

  const content = (
    <>
      {parentId ? (
        <button
          type="button"
          onClick={() => onOpen(parentId, "replaceState")}
          className={`inline-flex min-h-11 max-w-full items-center rounded-lg text-left text-sm text-ink-secondary underline underline-offset-4 ${focusRing}`}
        >
          <span className="truncate">← Back to {view.tasks.get(parentId)?.title ?? task.parentTitle ?? "task"}</span>
        </button>
      ) : null}
      <Failures failures={view.failures} scope={scope} />
      <div className="flex items-start gap-1">
        <CompleteCheckbox task={task} onChange={complete} />
        <div className="min-w-0 flex-1">
          <label htmlFor={`${id}-title`} className="sr-only">
            Task title
          </label>
          <textarea
            id={`${id}-title`}
            rows={1}
            value={title.draft ?? task.title}
            // A title is one line, also when several are pasted.
            onChange={(event) => title.change(event.target.value.replace(/\s*\n\s*/g, " "))}
            onBlur={() => void title.flush()}
            onKeyDown={(event) => {
              if (!isPlainEnter(event)) return;
              event.preventDefault();
              void title.flush();
            }}
            aria-invalid={title.error ? "true" : undefined}
            aria-describedby={title.error ? `${id}-title-error` : undefined}
            className={`field-sizing-content resize-none font-medium ${textBox(title.error)}`}
          />
          <FieldError
            id={`${id}-title-error`}
            message={title.error}
            onRetry={canRetry(title.draft?.trim(), isTitle) ? () => void title.flush() : undefined}
          />
          {task.isLater ? (
            <p className="mt-1 text-xs text-ink-secondary">Changes here count for every open date.</p>
          ) : null}
        </div>
      </div>
      <div className="space-y-2">
        {parentId ? null : <DueField task={task} changes={changes} onSplit={onSplit} />}
        <RepeatField
          task={task}
          changes={changes}
          onSkip={() => keepFocus(() => changes.skipOccurrence(task), onFocusLost)}
          onSplit={onSplit}
        />
        <div className={row}>
          <label htmlFor={`${id}-priority`} className={rowLabel}>
            Priority
          </label>
          <select
            id={`${id}-priority`}
            value={task.priority}
            onChange={(event) => changes.setPriority(task, Number(event.target.value) as Priority)}
            className={select}
          >
            {PRIORITY_NAMES.map((name, priority) => (
              <option key={name} value={priority}>
                {name}
              </option>
            ))}
          </select>
        </div>
        {parentId ? null : (
          <div className={row}>
            <label htmlFor={`${id}-list`} className={rowLabel}>
              List
            </label>
            <select
              id={`${id}-list`}
              value={task.listId}
              onChange={(event) => {
                const list = findListIn(overview, event.target.value);
                if (list) void changes.moveToList(task, list);
              }}
              className={select}
            >
              <ListOptions {...overview} />
            </select>
          </div>
        )}
        {parentId || columns.length === 0 ? null : (
          <div className={row}>
            <label htmlFor={`${id}-column`} className={rowLabel}>
              Column
            </label>
            <select
              id={`${id}-column`}
              value={columnValue(columns, task.columnId)}
              onChange={(event) => void changes.moveToColumn(task, columnFrom(columns, event.target.value))}
              className={select}
            >
              <ColumnOptions columns={columns} />
            </select>
          </div>
        )}
        <div className="flex items-start gap-3">
          <span aria-hidden="true" className={`${rowLabel} pt-3 lg:pt-2.5`}>
            Tags
          </span>
          <TagPicker task={task} tags={tags} onChange={(tag, isOn) => void changes.setTag(task, tag, isOn)} />
        </div>
      </div>
      {task.notes === undefined ? null : (
        <>
          <div>
            <label htmlFor={`${id}-notes`} className="mb-1 block text-sm font-medium">
              Notes
            </label>
            <textarea
              ref={notesField}
              id={`${id}-notes`}
              rows={6}
              placeholder="Add notes…"
              value={notes.draft ?? task.notes}
              onChange={(event) => notes.change(event.target.value)}
              onBlur={() => void notes.flush()}
              aria-invalid={notes.error ? "true" : undefined}
              aria-describedby={notes.error ? `${id}-notes-error` : undefined}
              className={`resize-y lg:text-sm ${textBox(notes.error)}`}
            />
            <FieldError
              id={`${id}-notes-error`}
              message={notes.error}
              onRetry={canRetry(notes.draft, isNotes) ? () => void notes.flush() : undefined}
            />
          </div>
          <EarlierNotes taskId={task.id} notes={notesField} flush={notes.flush} />
          {parentId ? null : (
            <Subtasks task={task} view={view} changes={changes} scope={scope} onOpen={(id) => onOpen(id, "pushState")}>
              <QuickAdd
                label="Add a subtask"
                placeholder="Add a subtask…"
                onAdd={(text) => changes.addSubtask(task.id, text)}
              />
            </Subtasks>
          )}
        </>
      )}
      <div className="flex min-h-11 items-center justify-between gap-3">
        <p role="status" className="text-sm text-ink-secondary">
          {status}
        </p>
        <button type="button" onClick={onDelete} className={`${secondaryButton} shrink-0 text-danger-ink`}>
          Delete task
        </button>
      </div>
    </>
  );
  if (!task.isUnsaved) return <div className="space-y-4">{content}</div>;
  return (
    <>
      <p className="mb-4 text-sm text-ink-secondary">You can change this once it is saved.</p>
      <fieldset disabled className="min-w-0 space-y-4">
        {content}
      </fieldset>
    </>
  );
}
