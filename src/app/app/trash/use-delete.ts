"use client";

import { type ChangeResult, GONE_ERROR_MESSAGE } from "../lists/change-result";
import type { Actions } from "../actions/action-switch";
import { useUndo } from "../shell/undo";
import { fetchTask } from "../tasks/store/api";
import { receiveDetail } from "../tasks/store/receive";
import { deleting, type StoredTask, waitingFor } from "../tasks/store/task-state";
import { useActions, useTasks } from "../tasks/store/tasks-provider";

type Named = { id: string; name: string };

/**
 * Moves things to the trash, and offers to undo that. Everything goes through the task store, which sends one change at a
 * time: so an undo comes after the delete, and a delete after what was typed just before it.
 */
export function useDelete() {
  const { store, save } = useTasks();
  const actions = useActions();
  const { offer } = useUndo();

  const undoing =
    ({ id, name }: Named, restore: Actions["restoreTask"], onRestored?: () => void) =>
    async () => {
      const outcome = await save(waitingFor(id), () => restore({ id }));
      if (outcome === "saved") onRestored?.();
      if (outcome === "saved") return { ok: true, message: `Restored “${name}”.` };
      const isGone = outcome === "not_found";
      return { ok: false, message: isGone ? GONE_ERROR_MESSAGE : `Could not restore “${name}”. It is in the Trash.` };
    };

  return {
    /** The task is gone at once, and is back if it could not be deleted. `scope` is the part of the page that says so. */
    async deleteTask({ id, title, occurrenceDate }: Pick<StoredTask, "id" | "title" | "occurrenceDate">, scope: string) {
      // It comes back without its rule, and the calendar needs that for the later dates.
      const readRepeat = () => {
        if (occurrenceDate) store.read(() => fetchTask(id), receiveDetail).catch(() => {});
      };
      const withdraw = offer({
        message: `Moved “${title}” to Trash.`,
        undo: undoing({ id, name: title }, actions.restoreTask, readRepeat),
      });
      const outcome = await save(deleting(id), () => actions.deleteTask({ id }));
      if (outcome === "saved") return;
      withdraw();
      if (outcome === "not_found") store.remove(id);
      const message = `Could not delete “${title}”. Please try again.`;
      store.fail({ scope, message: outcome === "not_found" ? GONE_ERROR_MESSAGE : message });
    },
    /** For `useChanges`, which shows it once it is saved, and says what went wrong. */
    async deleteList(list: Named): Promise<ChangeResult> {
      const outcome = await save(waitingFor(list.id), () => actions.deleteList({ id: list.id }));
      if (outcome === "failed" || outcome === "out_of_date") throw new Error("The list was not deleted");
      if (outcome === "saved") {
        offer({ message: `Moved list “${list.name}” to Trash.`, undo: undoing(list, actions.restoreList) });
      }
      return outcome;
    },
  };
}
