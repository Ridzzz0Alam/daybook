import { useOptimistic, useTransition } from "react";
import type { List } from "@/modules/lists/domain/lists";
import { CHANGE_ERROR_MESSAGE, GONE_ERROR_MESSAGE } from "../lists/change-result";
import { useActions, useTasks } from "../tasks/store/tasks-provider";

/**
 * Whether a list shows as a list or as a board, and a way to change that. It changes at once. If it was not saved, the old view comes back and `scope` says so.
 */
export function useListView(list: List, scope: string) {
  const { store } = useTasks();
  const actions = useActions();
  const [view, showView] = useOptimistic(list.view);
  const [, startTransition] = useTransition();

  function setView(next: List["view"]) {
    if (next === view) return;
    startTransition(async () => {
      showView(next);
      let message: string | null = null;
      try {
        const result = await actions.changeListView({ id: list.id, view: next });
        if (result !== "saved") message = result === "not_found" ? GONE_ERROR_MESSAGE : CHANGE_ERROR_MESSAGE;
      } catch {
        message = CHANGE_ERROR_MESSAGE;
      }
      if (message) store.fail({ scope, message });
    });
  }

  return [view, setView] as const;
}
