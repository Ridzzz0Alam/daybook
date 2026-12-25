"use client";

import { type ReactNode, useState } from "react";
import { flushSync } from "react-dom";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import type { MenuAction } from "../shell/action-menu";
import type { TaskChanges } from "../tasks/actions/use-task-changes";
import type { StoredTask } from "../tasks/store/task-state";
import { DeleteDialog } from "./delete-dialog";

/**
 * "Delete" for the menus of a page with tasks, and for the detail. For a repeating task it asks first what should go away.
 * `onPass` runs a change that can take the row away, and `onDelete` deletes the task. Both take care of the focus.
 */
export function useDeleteDialog(
  changes: TaskChanges,
  {
    onPass,
    onDelete,
  }: { onPass: (task: StoredTask, change: () => Promise<unknown>) => void; onDelete: (task: StoredTask) => void },
): {
  deleteAction: (task: StoredTask) => MenuAction;
  askDelete: (task: StoredTask) => void;
  deleteDialog: ReactNode;
} {
  const [task, setTask] = useState<StoredTask | null>(null);
  const askDelete = (row: StoredTask) => (isRepeating(row) ? setTask(row) : onDelete(row));
  /** The dialog first gives the focus back, so that it can move on from there. */
  const close = () => flushSync(() => setTask(null));

  return {
    askDelete,
    deleteAction: (row) => ({ label: isRepeating(row) ? "Delete…" : "Delete", onSelect: () => askDelete(row) }),
    deleteDialog: task ? (
      <DeleteDialog
        task={task}
        changes={changes}
        onSkip={() => {
          close();
          onPass(task, () => changes.skipOccurrence(task));
        }}
        onEnd={(now, last) => {
          close();
          onPass(task, () => changes.endBefore(now, last));
        }}
        onDelete={() => {
          close();
          onDelete(task);
        }}
        onClose={() => setTask(null)}
      />
    ) : null,
  };
}
