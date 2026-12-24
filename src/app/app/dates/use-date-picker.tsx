"use client";

import { type ReactNode, useEffect, useEffectEvent, useRef, useState } from "react";
import type { MenuAction } from "../shell/action-menu";
import type { StoredTask } from "../tasks/task-state";
import type { TaskChanges } from "../tasks/use-task-changes";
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
  const lastTask = useRef(task);
  const loseFocus = useEffectEvent((last: StoredTask) => onFocusLost?.(last));
  useEffect(() => {
    const last = lastTask.current;
    lastTask.current = task;
    if (last && !task && document.activeElement === document.body) loseFocus(last);
  }, [task]);

  return {
    // A subtask has no dates of its own.
    dateActions: (row) => (row.parentId ? [] : [{ label: "Change date…", onSelect: () => setTask(row) }]),
    datePicker: task ? <DatePicker task={task} changes={changes} onClose={() => setTask(null)} /> : null,
  };
}
