"use client";

import { RepeatMark } from "../repeats/repeat-mark";
import type { StoredTask } from "../tasks/store/task-state";
import { type DueText, dueText } from "./date-text";
import { useDates } from "./dates-provider";

const looks: Record<DueText["look"], string> = {
  overdue: "rounded-full bg-danger-bg px-2 font-medium text-danger-ink",
  today: "font-medium text-date-today-ink",
  plain: "text-ink-secondary",
};

/** The due date of a task on its row or card, 20px high, and whether it repeats. Nothing without a date. */
export function DueBadge({ id, task, className }: { id?: string; task: StoredTask; className: string }) {
  const due = dueText(task, useDates());
  if (!due) return null;
  return (
    <span id={id} className={`flex items-center gap-1 ${className}`}>
      {/* The server may know other short names of months than the browser. Then the server's stay. */}
      <span suppressHydrationWarning className={`min-w-0 truncate py-0.5 text-xs ${looks[due.look]}`}>
        <span className="sr-only">Due: </span>
        {due.text}
      </span>
      <RepeatMark task={task} />
    </span>
  );
}
