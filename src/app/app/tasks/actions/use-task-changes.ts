"use client";

import { uuidv7 } from "@/lib/ids/uuidv7";
import type { List } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import type { RepeatRule } from "@/modules/recurrence/domain/rule";
import { newRepeat, startOfRepeat } from "@/modules/tasks/domain/repeats";
import { datesIn, NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import { isRepeating, type Priority } from "@/modules/tasks/domain/tasks";
import { useDates } from "../../dates/dates-provider";
import type { TypedDate } from "../../dates/typed-date";
import { CHANGE_ERROR_MESSAGE, GONE_ERROR_MESSAGE } from "../../lists/change-result";
import { draggedMessage, dueAgainMessage } from "../../repeats/repeat-text";
import { useAnnounce } from "../../shell/app-shell";
import type { NeighbourTarget } from "../../shell/neighbours";
import { useUndo } from "../../shell/undo";
import { completing } from "../store/repeat-state";
import type { SaveResult } from "./save-result";
import {
  addingSubtask,
  addingTask,
  type Change,
  editing,
  moving,
  movingToList,
  type StoredTask,
  tagging,
} from "../store/task-state";
import { useActions, useTasks } from "../store/tasks-provider";
import { DATES_ERROR_MESSAGE, TASK_GONE_MESSAGE, UNDO_ERROR_MESSAGE, useRepeatChanges } from "./use-repeat-changes";

export const notMovedMessage = (title: string): string => `Could not move “${title}”. Please try again.`;

type Titled = { id: string; title: string };

const KEEP_TEXT_ERROR_MESSAGE = "Could not keep as text. Please edit the task.";

/** The changes a user can make to tasks. If one is not saved, the part of the page called `scope` says so. */
export function useTaskChanges(scope: string) {
  const { store, save } = useTasks();
  const actions = useActions();
  const context = useDates();
  const announce = useAnnounce();
  const { offer } = useUndo();
  const repeats = useRepeatChanges(scope);

  /** `offerText` shows "Keep as text", and answers with how to take that away again. */
  function add(
    task: Titled,
    change: Change,
    send: () => Promise<SaveResult>,
    offerText?: (isAdded: () => boolean) => () => void,
  ) {
    // Trying again sends the same id, so a task whose answer was lost is not added twice.
    const attempt = async () => {
      let isAdded = false;
      const withdraw = offerText?.(() => isAdded);
      const outcome = await save(change, async () => {
        const result = await send();
        isAdded = result.status === "saved";
        return result;
      });
      if (outcome === "saved") return;
      withdraw?.();
      store.fail({ scope, message: `Could not add “${task.title}”.`, retry: () => void attempt() });
    };
    void attempt();
  }

  /** Offers to turn the typed date of a new task back into text. The title, the date and its repeat go back together, or none does. */
  function offerKeepingText(id: string, { changeId, title }: { changeId: string; title: string }, dateText: string) {
    return (isAdded: () => boolean) =>
      offer({
        message: `Due ${dateText}.`,
        label: "Keep as text",
        undo: async () => {
          // This waits until the task was sent. If that failed there is nothing to change, and the page says so already.
          const outcome = await save(editing(id, { title, ...NO_DATES, occurrenceDate: null, repeat: null }), async () =>
            isAdded() ? actions.undoTaskDates({ id, changeId }) : { status: "not_found" },
          );
          if (outcome === "saved") return { ok: true, message: "Kept as text." };
          return isAdded() ? { ok: false, message: KEEP_TEXT_ERROR_MESSAGE } : { ok: true, message: "" };
        },
      });
  }

  async function change(task: Titled, message: string, make: Change, send: () => Promise<SaveResult>) {
    const outcome = await save(make, send);
    if (outcome === "saved") return outcome;
    if (outcome === "not_found") store.remove(task.id);
    store.fail({ scope, message: outcome === "not_found" ? GONE_ERROR_MESSAGE : message });
    return outcome;
  }

  return {
    ...repeats,
    /**
     * At the top of the list or, with `columnId`, at the end of a column of its board. `date` is what was recognised in
     * `text`, which can be put back afterwards. Without it, the task gets `dates`, if there are any.
     */
    addTask(
      listId: string,
      text: string,
      date: TypedDate | null,
      { columnId, dates }: { columnId?: string | null; dates?: TaskDates } = {},
    ) {
      const task = { id: uuidv7(), title: date?.title ?? text, ...(date?.dates ?? dates) };
      const start = date?.rule && startOfRepeat(date.rule, date.dates);
      const repeat = date?.rule && start ? newRepeat(date.rule, start) : null;
      const place = columnId === undefined ? {} : { columnId, place: "end" as const };
      const typed = date ? { changeId: uuidv7(), title: text } : undefined;
      add(
        task,
        addingTask(listId, repeat ? { ...task, occurrenceDate: repeat.occurrenceDate, repeat } : task, columnId),
        () => actions.addTask({ ...task, listId, ...place, typed, rule: repeat?.rule }),
        date && typed ? offerKeepingText(task.id, typed, date.shortText) : undefined,
      );
    },
    addSubtask(parentId: string, title: string) {
      const task = { id: uuidv7(), title };
      add(task, addingSubtask(parentId, task), () => actions.addSubtask({ ...task, parentId }));
    },
    /** Of a repeating task, this completes the occurrence that `task` shows. A completed one becomes a task of its own. */
    async setCompleted(task: StoredTask, completed: boolean) {
      if (completed && isRepeating(task)) return repeats.completeOccurrence(task);
      const { id, title } = task;
      const wasOccurrence = !completed && task.occurrenceDate !== null;
      announce(`${completed ? "Completed" : "Reopened"} “${title}”${wasOccurrence ? " as a task that does not repeat" : ""}.`);
      const outcome = await change(
        task,
        `Could not ${completed ? "complete" : "reopen"} “${title}”. Please try again.`,
        completing(id, completed ? new Date() : null),
        () => (completed ? actions.markCompleted({ id }) : actions.markOpen({ id })),
      );
      // Refused because it repeats since, in another tab for example.
      if (completed && outcome === "invalid") void repeats.readAgain(id);
    },
    setPriority(task: Titled, priority: Priority) {
      const { id } = task;
      void change(task, CHANGE_ERROR_MESSAGE, editing(id, { priority }), () => actions.changeTask({ id, priority }));
    },
    /**
     * The date picker stays open until this is saved, or the task turns out to be gone, so that what was typed is still
     * there after a failure. With a `rule`, the task repeats from the first date that fits. `showError` gets the message, and says whether the picker was still there to show it.
     */
    async setDates(
      { id }: Titled,
      dates: TaskDates,
      rule: RepeatRule | null,
      showError: (message: string) => boolean,
    ): Promise<"saved" | "gone" | "failed"> {
      const start = rule && startOfRepeat(rule, dates);
      const repeat = rule && start ? newRepeat(rule, start) : null;
      const change = repeat && start ? { ...start.dates, occurrenceDate: repeat.occurrenceDate, repeat } : dates;
      const outcome = await save(editing(id, change), () => actions.changeTaskDates({ id, ...dates, rule: repeat?.rule }));
      if (outcome === "saved") return "saved";
      if (outcome === "not_found") {
        store.remove(id);
        store.fail({ scope, message: TASK_GONE_MESSAGE });
        return "gone";
      }
      // It repeats since, in another tab for example.
      const message = repeats.explain(id, outcome, DATES_ERROR_MESSAGE);
      if (!showError(message)) store.fail({ scope, message });
      return "failed";
    },
    /** Moves a task that does not repeat, as dragging in the calendar does: at once, with "Undo". Answers whether it was saved. */
    async dragTo(task: StoredTask, dates: TaskDates): Promise<boolean> {
      const { id, title } = task;
      const before = datesIn(task);
      const send = (to: TaskDates) => save(editing(id, to), () => actions.changeTaskDates({ id, ...to }));
      const withdraw = offer({
        message: draggedMessage(title, dates, context),
        undo: async () => {
          const outcome = await send(before);
          if (outcome === "saved") return { ok: true, message: dueAgainMessage(title, before, context) };
          return { ok: false, message: repeats.explain(id, outcome, UNDO_ERROR_MESSAGE) };
        },
      });
      const outcome = await send(dates);
      if (outcome === "saved") return true;
      withdraw();
      store.fail({ scope, message: repeats.explain(id, outcome, notMovedMessage(title)) });
      return false;
    },
    /** Without a date, a task cannot repeat, so that goes away with it. */
    async removeDates(task: StoredTask) {
      const { id, dueDate, dueAt, startDate, startAt, timeZone, occurrenceDate, repeat } = task;
      const dates = { dueDate, dueAt, startDate, startAt, timeZone, occurrenceDate, repeat };
      const what = isRepeating(task) ? "due date and repeat" : startDate || startAt ? "dates" : "due date";
      const input = { id, changeId: uuidv7() };
      const withdraw = offer({
        message: `Removed ${what}.`,
        undo: async () => {
          const outcome = await save(editing(id, dates), () => actions.undoTaskDates(input));
          if (outcome === "saved") return { ok: true, message: `Restored ${what}.` };
          if (outcome === "not_found") {
            store.remove(id);
            return { ok: false, message: TASK_GONE_MESSAGE };
          }
          const isLate = outcome === "out_of_date";
          return { ok: false, message: isLate ? "Could not undo: the task changed since." : DATES_ERROR_MESSAGE };
        },
      });
      const outcome = await save(editing(id, { ...NO_DATES, occurrenceDate: null, repeat: null }), () => actions.removeTaskDates(input));
      if (outcome === "saved") return;
      withdraw();
      if (outcome === "not_found") store.remove(id);
      store.fail({ scope, message: outcome === "not_found" ? TASK_GONE_MESSAGE : DATES_ERROR_MESSAGE });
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
