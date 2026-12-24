"use client";

import { type ReactNode, useState } from "react";
import type { MenuAction } from "../shell/action-menu";
import type { StoredTask } from "../tasks/task-state";
import type { TaskChanges } from "../tasks/use-task-changes";
import { DatePicker } from "./date-picker";

/** "Change date…" for the menus of a page with tasks, and the date picker that it opens. */
export function useDatePicker(changes: TaskChanges): {
  dateActions: (task: StoredTask) => MenuAction[];
  datePicker: ReactNode;
} {
  const [task, setTask] = useState<StoredTask | null>(null);
  return {
    // A subtask has no dates of its own.
    dateActions: (row) => (row.parentId ? [] : [{ label: "Change date…", onSelect: () => setTask(row) }]),
    datePicker: task ? <DatePicker task={task} changes={changes} onClose={() => setTask(null)} /> : null,
  };
}
