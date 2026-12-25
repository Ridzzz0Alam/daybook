"use client";

import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CalendarIcon, CloseIcon } from "../shell/icons";
import { focusRing } from "../shell/styles";
import type { StoredTask } from "../tasks/store/task-state";
import type { TaskChanges } from "../tasks/actions/use-task-changes";
import { iconButton } from "./date-field";
import { DatePicker } from "./date-picker";
import { type DueText, dueText, startText } from "./date-text";
import { useDates } from "./dates-provider";

const looks: Record<DueText["look"] | "none", string> = {
  overdue: "text-danger-ink",
  today: "text-date-today-ink",
  plain: "",
  none: "text-ink-muted",
};

/**
 * The dates of a task in its details: a button that opens the date picker, and one that removes them. A later occurrence
 * does not have that one, because it would remove the dates of the whole task.
 */
export function DueField({
  task,
  changes,
  onSplit,
}: {
  task: StoredTask;
  changes: TaskChanges;
  onSplit: (newId: string) => void;
}) {
  const context = useDates();
  const startId = useId();
  const [isChoosing, setChoosing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const due = dueText(task, context);
  const start = startText(task, context);
  const text = due?.text ?? "Add due date";
  const value = (
    <>
      {due ? <CalendarIcon /> : null}
      {/* As in `DueBadge`: the server may know other short names of months. */}
      <span suppressHydrationWarning className="truncate">
        {text}
      </span>
    </>
  );
  const look = `flex h-11 min-w-0 flex-1 items-center gap-2 text-sm lg:h-10 ${looks[due?.look ?? "none"]}`;

  return (
    <div className="flex items-start gap-3">
      <span aria-hidden="true" className="w-16 shrink-0 pt-3 text-sm text-ink-secondary lg:pt-2.5">
        Due
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex gap-1">
          <button
            ref={button}
            type="button"
            aria-haspopup="dialog"
            aria-label={`Due, ${text}`}
            aria-describedby={start ? startId : undefined}
            suppressHydrationWarning
            onClick={() => setChoosing(true)}
            className={`rounded-lg border border-border-control bg-surface-card px-3 text-left ${look} ${focusRing}`}
          >
            {value}
          </button>
          {due && !task.isLater ? (
            <button
              type="button"
              aria-label="Remove due date"
              onClick={() => {
                flushSync(() => void changes.removeDates(task));
                button.current?.focus();
              }}
              className={iconButton}
            >
              <CloseIcon />
            </button>
          ) : null}
        </div>
        {start ? (
          <p id={startId} suppressHydrationWarning className="mt-1 text-xs text-ink-secondary">
            Starts: {start}
          </p>
        ) : null}
      </div>
      {isChoosing ? <DatePicker task={task} changes={changes} onClose={() => setChoosing(false)} onSplit={onSplit} /> : null}
    </div>
  );
}
