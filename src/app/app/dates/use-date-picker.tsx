"use client";

import { type ReactNode, useState } from "react";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import type { MenuAction } from "../shell/action-menu";
import { useLostFocus } from "../shell/use-lost-focus";
import type { StoredTask } from "../tasks/store/task-state";
import type { TaskChanges } from "../tasks/actions/use-task-changes";
import { DatePicker } from "./date-picker";

/**
 * "Change date…" for the menus of a page with tasks, and the date picker that it opens. The focus goes back to the menu's
 * button. If that is gone, because the row went elsewhere with its new date, `onFocusLost` is called.
 */
export function useDatePicker(
  changes: TaskChanges,
  onFocusLost?: (task: StoredTask) => void,
): {
  dateActions: (task: StoredTask) => MenuAction[];
  datePicker: ReactNode;
} {
  const [task, setTask] = useState<StoredTask | null>(null);
  useLostFocus(task, onFocusLost);

  return {
    // A subtask has no dates of its own. The dates of a repeating task cannot be changed here.
    dateActions: (row) => (row.parentId || isRepeating(row) ? [] : [{ label: "Change date…", onSelect: () => setTask(row) }]),
    datePicker: task ? <DatePicker task={task} changes={changes} onClose={() => setTask(null)} /> : null,
  };
}
