"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useAddressQuery } from "../shell/address-provider";
import { useCover } from "../shell/app-shell";
import { useDelete } from "../trash/use-delete";
import { changeAddress } from "./address";
import type { OpenTask } from "./task-detail";
import type { StoredTask } from "./task-state";
import type { TaskView } from "./task-store";

const TASK_PARAM = "task";

/** The parts of a row that can take the focus. */
const CONTROLS = { checkbox: "input", title: ":scope > button", menu: "[aria-haspopup=menu]" };
type Control = keyof typeof CONTROLS;

/** The open task is in the address, so that Back closes it and a reload keeps it. */
const showTask = (id: string | null, how: "pushState" | "replaceState") => changeAddress({ [TASK_PARAM]: id }, how);

/**
 * What every page with rows of tasks does: it has one task open beside them, and moves the focus when a row leaves.
 * `root` is around the rows, and `heading` takes the focus when no row can. `scope` is as in `useTaskChanges`.
 */
export function useOpenTask(view: TaskView, scope: string) {
  const { deleteTask } = useDelete();
  // The address follows a moment later. Until then the detail must not say that the task is gone.
  const [closedId, setClosedId] = useState<string | null>(null);
  const taskParam = useAddressQuery().get(TASK_PARAM);
  const openId = taskParam === closedId ? null : taskParam;
  const isCovered = useCover(openId !== null);

  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastOpenId = useRef(openId);
  /** What the open task was opened with. A calendar can have more than one row for it. */
  const opener = useRef<Element | null>(null);

  /** The focus goes to the first of these tasks that has a row in the page. */
  function focusRow(ids: (string | null | undefined)[], control: Control) {
    const row = ids
      .map((id) => (id ? root.current?.querySelector(`[data-task="${CSS.escape(id)}"]`) : null))
      .find(Boolean);
    (row?.querySelector<HTMLElement>(CONTROLS[control]) ?? heading.current)?.focus();
  }

  // Closing the task detail takes the focus with it. It goes back to the row of the task.
  useEffect(() => {
    const lastId = lastOpenId.current;
    lastOpenId.current = openId;
    if (openId || !lastId || document.activeElement !== document.body) return;
    const button = opener.current;
    const isThere = button instanceof HTMLElement && button.isConnected;
    if (isThere && button.closest("[data-task]")?.getAttribute("data-task") === lastId) button.focus();
    else focusRow([lastId, view.tasks.get(lastId)?.parentId], "title");
  }, [openId, view.tasks]);

  const openTask: OpenTask = (id, how) => {
    setClosedId(null);
    showTask(id, how);
  };

  /** Makes a change that takes a task out of `rows`, and moves the focus to the one next to it. */
  function leaveRow(task: StoredTask, rows: StoredTask[], control: Control, change: () => void) {
    const index = rows.findIndex(({ id }) => id === task.id);
    const others = (part: StoredTask[]) => part.filter(({ parentId }) => parentId !== task.id);
    const neighbour = others(rows.slice(index + 1))[0] ?? others(rows.slice(0, Math.max(index, 0))).at(-1);
    flushSync(change);
    focusRow([neighbour?.id], control);
  }

  /** Deletes a task from its row or from its detail, which closes if it shows the task or a subtask of it. */
  function remove(task: StoredTask, rows: StoredTask[]) {
    const closes = openId !== null && (openId === task.id || view.tasks.get(openId)?.parentId === task.id);
    const change = () => {
      if (closes) setClosedId(openId);
      void deleteTask(task, scope);
    };
    if (task.parentId && !rows.some(({ id }) => id === task.id)) {
      flushSync(change);
      focusRow([task.parentId], "title");
    } else leaveRow(task, rows, "title", change);
    if (closes) showTask(null, "replaceState");
  }

  return {
    root,
    heading,
    openId,
    isCovered,
    openTask,
    /** For a click on a row. */
    openRow(task: StoredTask) {
      opener.current = document.activeElement;
      openTask(task.id, openId ? "replaceState" : "pushState");
    },
    closeTask: () => showTask(null, "replaceState"),
    focusRow,
    leaveRow,
    remove,
  };
}
