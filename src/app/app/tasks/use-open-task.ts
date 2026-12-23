"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useCover } from "../shell/app-shell";
import { useDelete } from "../trash/use-delete";
import { changeAddress } from "./address";
import type { OpenTask } from "./task-detail";
import type { StoredTask } from "./task-state";
import type { TaskView } from "./task-store";

const TASK_PARAM = "task";

/** The parts of a row that can take the focus. */
const CONTROLS = { checkbox: "input", title: ":scope > button" };
type Control = keyof typeof CONTROLS;

/**
 * For a page that shows tasks in rows, and the open one beside them (over them on small screens). The open task is in
 * the address, so that Back closes it and a reload keeps it. `rowsWith` gives the rows among which a task is shown.
 * `root` goes around the rows, and `heading` takes the focus when there is no row for it.
 */
export function useOpenTask(view: TaskView, scope: string, rowsWith: (task: StoredTask) => StoredTask[]) {
  const { deleteTask } = useDelete();
  // The address follows a moment later. Until then the detail must not say that the task is gone.
  const [closedId, setClosedId] = useState<string | null>(null);
  const taskParam = useSearchParams().get(TASK_PARAM);
  const openId = taskParam === closedId ? null : taskParam;
  const isCovered = useCover(openId !== null);

  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastOpenId = useRef(openId);

  /** Moves the focus to the first of these tasks that has a row. */
  function focusRow(control: Control, ...ids: (string | null | undefined)[]) {
    const rows = ids.map((id) => (id ? root.current?.querySelector(`[data-task="${CSS.escape(id)}"]`) : null));
    const row = rows.find((found) => found);
    (row?.querySelector<HTMLElement>(CONTROLS[control]) ?? heading.current)?.focus();
  }

  // Closing the task detail takes the focus with it. It goes back to the row of the task, or of the task it belongs to.
  useEffect(() => {
    const lastId = lastOpenId.current;
    lastOpenId.current = openId;
    if (openId || !lastId || document.activeElement !== document.body) return;
    focusRow("title", lastId, view.tasks.get(lastId)?.parentId);
  }, [openId, view.tasks]);

  const openTask: OpenTask = (id, how) => {
    setClosedId(null);
    changeAddress(TASK_PARAM, id, how);
  };

  const closeTask = () => changeAddress(TASK_PARAM, null, "replaceState");

  /** Makes a change that takes a row away, and moves the focus to the one next to it. */
  function leaveRow(task: StoredTask, control: Control, change: () => void) {
    // Its subtasks may have rows too, and go with it.
    const rows = rowsWith(task).filter(({ parentId }) => parentId !== task.id);
    const index = rows.findIndex(({ id }) => id === task.id);
    const neighbour = rows[index + 1] ?? rows[index - 1];
    flushSync(change);
    focusRow(control, neighbour?.id);
  }

  /** Deletes a task from its row or from its detail, which closes if it shows the task or a subtask of it. */
  function remove(task: StoredTask) {
    const closes = openId !== null && (openId === task.id || view.tasks.get(openId)?.parentId === task.id);
    const change = () => {
      if (closes) setClosedId(openId);
      void deleteTask(task, scope);
    };
    if (task.parentId && !rowsWith(task).some(({ id }) => id === task.id)) {
      flushSync(change);
      focusRow("title", task.parentId);
    } else leaveRow(task, "title", change);
    if (closes) closeTask();
  }

  /** For the title of a row. */
  const openRow = (task: StoredTask) => openTask(task.id, openId ? "replaceState" : "pushState");

  return { openId, isCovered, root, heading, openTask, openRow, closeTask, leaveRow, remove };
}
