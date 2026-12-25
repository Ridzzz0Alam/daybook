"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { isValidDate, type LocalDate } from "@/lib/dates/local-date";
import { useAddressQuery } from "../../shell/address-provider";
import { useCover } from "../../shell/app-shell";
import { keepFocus } from "../../shell/keep-focus";
import { useDelete } from "../../trash/use-delete";
import { changeAddress } from "../address";
import { rowKey } from "../store/repeat-state";
import type { OpenTask } from "./task-detail";
import type { StoredTask } from "../store/task-state";
import type { TaskView } from "../store/task-store";

const TASK_PARAM = "task";
/** The original date of the later occurrence that is open, in the calendar. */
const ON_PARAM = "on";

/** The parts of a row that can take the focus. */
const CONTROLS = { checkbox: "input", title: ":scope > button", menu: "[aria-haspopup=menu]" };
type Control = keyof typeof CONTROLS;

/** The open task is in the address, so that Back closes it and a reload keeps it. */
const showTask = (id: string | null, how: "pushState" | "replaceState", on: LocalDate | null = null) =>
  changeAddress({ [TASK_PARAM]: id, [ON_PARAM]: on }, how);

/** The names that the row of a task can have in the page, the best one first. */
const namesOf = (task: StoredTask | undefined) => (task ? [rowKey(task), task.id] : []);

/**
 * What every page with rows of tasks does: it has one task open beside them, and moves the focus when a row leaves.
 * `root` is around the rows, and `heading` takes the focus when no row can. `scope` is as in `useTaskChanges`.
 */
export function useOpenTask(view: TaskView, scope: string) {
  const { deleteTask } = useDelete();
  // The address follows a moment later. Until then the detail must not say that the task is gone.
  const [closedId, setClosedId] = useState<string | null>(null);
  const params = useAddressQuery();
  const taskParam = params.get(TASK_PARAM);
  const openId = taskParam === closedId ? null : taskParam;
  const onParam = params.get(ON_PARAM);
  const openOn = openId && onParam && isValidDate(onParam) ? onParam : null;
  // A later occurrence becomes the current one when those before it are done.
  const isLater = openOn !== null && view.tasks.get(openId ?? "")?.occurrenceDate !== openOn;
  const openRowId = isLater ? `${openId} ${openOn}` : openId;
  const isCovered = useCover(openId !== null);

  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const lastOpen = useRef({ openId, openRowId });
  /** What the open task was opened with. A calendar can have more than one row for it. */
  const opener = useRef<Element | null>(null);

  /** The focus goes to the first of these tasks that has a row in the page, or to `other`. A name is an id or a `rowKey`. */
  function focusRow(names: (string | null | undefined)[], control: Control, other?: HTMLElement | null) {
    const row = names
      .map((name) => {
        const value = name && CSS.escape(name);
        return value ? root.current?.querySelector(`[data-row="${value}"], [data-task="${value}"]`) : null;
      })
      .find(Boolean);
    (row?.querySelector<HTMLElement>(CONTROLS[control]) ?? other ?? heading.current)?.focus();
  }

  // Closing the task detail takes the focus with it. It goes back to the row of the task.
  useEffect(() => {
    const { openId: lastId, openRowId: lastRowId } = lastOpen.current;
    lastOpen.current = { openId, openRowId };
    if (openId || !lastId || document.activeElement !== document.body) return;
    const button = opener.current;
    const isThere = button instanceof HTMLElement && button.isConnected;
    if (isThere && button.closest("[data-task]")?.getAttribute("data-task") === lastId) button.focus();
    else focusRow([lastRowId, lastId, view.tasks.get(lastId)?.parentId], "title");
  }, [openId, openRowId, view.tasks]);

  const openTask: OpenTask = (id, how) => {
    setClosedId(null);
    showTask(id, how);
  };

  /** Makes a change that takes a task out of `rows`, and moves the focus to the one next to it. */
  function leaveRow(task: StoredTask, rows: StoredTask[], control: Control, change: () => void) {
    const index = rows.findIndex((row) => rowKey(row) === rowKey(task));
    const others = (part: StoredTask[]) => part.filter(({ id, parentId }) => id !== task.id && parentId !== task.id);
    const neighbour = others(rows.slice(index + 1))[0] ?? others(rows.slice(0, Math.max(index, 0))).at(-1);
    flushSync(change);
    focusRow(namesOf(neighbour), control);
  }

  /**
   * Completes or skips the occurrence in a row. The focus stays there. If the row is gone, now or once the server has
   * answered, the one that was next to it gets the focus.
   */
  function passRow(task: StoredTask, rows: StoredTask[], control: Control, change: () => Promise<unknown>) {
    const index = rows.findIndex((row) => rowKey(row) === rowKey(task));
    const neighbour = rows[index + 1] ?? rows[index - 1];
    keepFocus(change, () => focusRow(namesOf(neighbour), control));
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
    /** The original date in the address, if it is about a later occurrence. */
    openOn: isLater ? openOn : null,
    /** The detail is another one for another date, but stays when a later occurrence becomes the current one. */
    openKey: `${openId} ${openOn}`,
    /** What `isOpenRow` compares with. */
    openRowId,
    isCovered,
    openTask,
    /** For a click on a row. */
    openRow(task: StoredTask) {
      opener.current = document.activeElement;
      setClosedId(null);
      showTask(task.id, openId ? "replaceState" : "pushState", task.isLater ? task.occurrenceDate : null);
    },
    closeTask: () => showTask(null, "replaceState"),
    focusRow,
    leaveRow,
    passRow,
    remove,
  };
}
