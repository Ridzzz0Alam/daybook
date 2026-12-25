"use client";

import { type ReactNode, useState } from "react";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import type { MenuAction } from "../shell/action-menu";
import { useLostFocus } from "../shell/use-lost-focus";
import type { StoredTask } from "../tasks/store/task-state";
import type { TaskChanges } from "../tasks/actions/use-task-changes";
import { RepeatDialog } from "./repeat-dialog";

/** A task repeats from its due date on, so it needs one. A subtask has none, and a completed task is done. */
export const canRepeat = ({ parentId, completedAt, dueDate, dueAt }: StoredTask): boolean =>
  parentId === null && completedAt === null && (dueDate !== null || dueAt !== null);

/**
 * "Repeat…" and "Skip this one" for the menus of a page with tasks, and the dialog that the first one opens. `onSkip`
 * takes care of the focus too. `onFocusLost` is as in `useDatePicker`.
 */
export function useRepeatDialog(
  changes: TaskChanges,
  { onSkip, onFocusLost }: { onSkip: (task: StoredTask) => void; onFocusLost?: (task: StoredTask) => void },
): {
  repeatActions: (task: StoredTask) => MenuAction[];
  repeatDialog: ReactNode;
} {
  const [task, setTask] = useState<StoredTask | null>(null);
  useLostFocus(task, onFocusLost);
  return {
    repeatActions: (row) =>
      canRepeat(row)
        ? [
            { label: "Repeat…", onSelect: () => setTask(row) },
            ...(isRepeating(row) ? [{ label: "Skip this one", onSelect: () => onSkip(row) }] : []),
          ]
        : [],
    repeatDialog: task ? <RepeatDialog task={task} changes={changes} onClose={() => setTask(null)} /> : null,
  };
}
