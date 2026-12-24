"use client";

import { useId, useRef, useState } from "react";
import { CalendarIcon, CloseIcon } from "../shell/icons";
import { focusRing } from "../shell/styles";
import type { StoredTask } from "../tasks/task-state";
import type { TaskChanges } from "../tasks/use-task-changes";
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

/** The dates of a task in its details: a button that opens the date picker, and one that removes them. */
export function DueField({ task, changes }: { task: StoredTask; changes: TaskChanges }) {
  const context = useDates();
  const startId = useId();
  const [isChoosing, setChoosing] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const due = dueText(task, context);
  const start = startText(task, context);
  const text = due?.text ?? "Add due date";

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
            // As in `DueBadge`: the server may know other short names of months.
            suppressHydrationWarning
            onClick={() => setChoosing(true)}
            className={`flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg border border-border-control bg-surface-card px-3 text-left text-sm lg:h-10 ${looks[due?.look ?? "none"]} ${focusRing}`}
          >
            {due ? <CalendarIcon /> : null}
            <span suppressHydrationWarning className="truncate">
              {text}
            </span>
          </button>
          {due ? (
            <button
              type="button"
              aria-label="Remove due date"
              onClick={() => {
                button.current?.focus();
                void changes.removeDates(task);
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
      {isChoosing ? <DatePicker task={task} changes={changes} onClose={() => setChoosing(false)} /> : null}
    </div>
  );
}
