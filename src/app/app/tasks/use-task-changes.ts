"use client";

import { uuidv7 } from "@/lib/ids/uuidv7";
import type { List } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import type { Priority } from "@/modules/tasks/domain/tasks";
import { CHANGE_ERROR_MESSAGE, GONE_ERROR_MESSAGE } from "../lists/change-result";
import { useAnnounce } from "../shell/app-shell";
import type { NeighbourTarget } from "../shell/neighbours";
import * as actions from "./actions";
import type { SaveResult } from "./save-result";
import { addingSubtask, addingTask, type Change, completing, editing, moving, movingToList, tagging } from "./task-state";
import { useTasks } from "./tasks-provider";

type Titled = { id: string; title: string };

/** The changes a user can make to tasks. If one is not saved, the part of the page called `scope` says so. */
export function useTaskChanges(scope: string) {
  const { store, save } = useTasks();
  const announce = useAnnounce();

  function add(task: Titled, change: Change, send: () => Promise<SaveResult>) {
    // Trying again sends the same id, so a task whose answer was lost is not added twice.
    const attempt = async () => {
      if ((await save(change, send)) === "saved") return;
      store.fail({ scope, message: `Could not add “${task.title}”.`, retry: () => void attempt() });
    };
    void attempt();
  }

  async function change(task: Titled, message: string, make: Change, send: () => Promise<SaveResult>) {
    const outcome = await save(make, send);
    if (outcome === "saved") return;
    if (outcome === "not_found") store.remove(task.id);
    store.fail({ scope, message: outcome === "not_found" ? GONE_ERROR_MESSAGE : message });
  }

  return {
    /** At the top of the list or, with `columnId`, at the end of a column of its board. */
    addTask(listId: string, title: string, columnId?: string | null) {
      const task = { id: uuidv7(), title };
      const place = columnId === undefined ? {} : { columnId, place: "end" as const };
      add(task, addingTask(listId, task, columnId), () => actions.addTask({ ...task, listId, ...place }));
    },
    addSubtask(parentId: string, title: string) {
      const task = { id: uuidv7(), title };
      add(task, addingSubtask(parentId, task), () => actions.addSubtask({ ...task, parentId }));
    },
    setCompleted(task: Titled, completed: boolean) {
      const { id, title } = task;
      announce(`${completed ? "Completed" : "Reopened"} “${title}”.`);
      void change(
        task,
        `Could not ${completed ? "complete" : "reopen"} “${title}”. Please try again.`,
        completing(id, completed ? new Date() : null),
        () => (completed ? actions.markCompleted({ id }) : actions.markOpen({ id })),
      );
    },
    setPriority(task: Titled, priority: Priority) {
      const { id } = task;
      void change(task, CHANGE_ERROR_MESSAGE, editing(id, { priority }), () => actions.changeTask({ id, priority }));
    },
    async setTag({ id, title }: Titled, tag: Tag, isOn: boolean) {
      announce(isOn ? `Added #${tag.name} to “${title}”.` : `Removed #${tag.name} from “${title}”.`);
      const input = { id, tagId: tag.id };
      const outcome = await save(tagging(id, tag.id, isOn), () =>
        isOn ? actions.putTagOnTask(input) : actions.takeTagOffTask(input),
      );
      // Either the task or the tag may be gone, so the task stays until the page loads again.
      if (outcome === "saved") return;
      const failed = `Could not ${isOn ? "add" : "remove"} #${tag.name}. Please try again.`;
      store.fail({ scope, message: outcome === "not_found" ? GONE_ERROR_MESSAGE : failed });
    },
    /** With `columnId`, also to that column of the board, or to none for `null`. */
    async moveTask({ id, title }: Titled, target: NeighbourTarget | undefined, columnId?: string | null) {
      const outcome = await save(moving(id, target, columnId), () => actions.changeTaskPlace({ id, target, columnId }));
      // Either of the two tasks may be gone, so both stay until the page loads again.
      if (outcome === "saved") return;
      store.fail({ scope, message: `Could not move ${title}. Returned to its previous position.` });
    },
    /** The task keeps its place in the list, so in the list view nothing jumps. */
    async moveToColumn(task: Titled, column: { id: string | null; name: string }) {
      const { id, title } = task;
      announce(`Moved “${title}” to ${column.name}.`);
      const outcome = await save(moving(id, undefined, column.id), () =>
        actions.changeTaskPlace({ id, columnId: column.id }),
      );
      if (outcome !== "saved") store.fail({ scope, message: `Could not move “${title}” to ${column.name}.` });
    },
    async moveToList(task: Titled, list: List) {
      const { id, title } = task;
      announce(`Moved “${title}” to ${list.name}.`);
      const outcome = await save(movingToList(id, list.id), () => actions.changeTaskList({ id, listId: list.id }));
      // Either the task or the list may be gone, so the task stays until the page loads again.
      if (outcome !== "saved") store.fail({ scope, message: `Could not move “${title}” to ${list.name}.` });
    },
  };
}

export type TaskChanges = ReturnType<typeof useTaskChanges>;
