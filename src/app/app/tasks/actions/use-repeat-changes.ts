"use client";

import { useRef } from "react";
import { uuidv7 } from "@/lib/ids/uuidv7";
import type { RepeatRule } from "@/modules/recurrence/domain/rule";
import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { endBefore, moveOnly, startAgain } from "@/modules/tasks/domain/change-repeats";
import { lastOccurrenceBefore } from "@/modules/tasks/domain/later-occurrences";
import { newRepeat, startOfRepeat, type StoredRepeat } from "@/modules/tasks/domain/repeats";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import type { ListedTask } from "@/modules/tasks/domain/tasks";
import { useDates } from "../../dates/dates-provider";
import {
  changedFromMessage,
  completedMessage,
  dueAgainMessage,
  endsMessage,
  movedMessage,
  repeatsMessage,
  skippedMessage,
  splitMessage,
} from "../../repeats/repeat-text";
import { useUndo } from "../../shell/undo";
import { undoTaskDates } from "./actions";
import { fetchTask, NotFoundError } from "../store/api";
import { receiveDetail } from "../store/receive";
import * as actions from "./repeat-actions";
import { beforePassing, changingRule, knownRepeat, occurrenceOf, passing, restoring, stoppingRepeat } from "../store/repeat-state";
import type { SaveResult } from "./save-result";
import type { StoredTask } from "../store/task-state";
import { useTasks } from "../store/tasks-provider";

export const TASK_GONE_MESSAGE = "That task no longer exists.";
const CHANGED_MESSAGE = "This repeating task changed meanwhile. Please try again.";
const UNDO_LATE_MESSAGE = "Could not undo: the task changed since.";
export const UNDO_ERROR_MESSAGE = "Could not undo. Please try again.";
const RULE_ERROR_MESSAGE = "Could not save the repeat. Please try again.";

export const DATES_ERROR_MESSAGE = "Could not save date. Please try again.";

/** How long the box of a completed occurrence stays checked at least. A double click must not complete two of them. */
const HELD_MS = 600;

type Refusal = Exclude<Awaited<ReturnType<ReturnType<typeof useTasks>["save"]>>, "saved">;

export type OpenOccurrence = { task: StoredTask; stored: StoredRepeat };

/** For the dialog to say `message`. `newId` is the task with the later occurrences after a split. */
export type SavedRule = { status: "saved"; message: string; newId?: string };
/** Answers to a dialog that stays open until its change is saved. */
export type RuleOutcome = SavedRule | { status: "gone" | "failed" };

/** Only the dates of a task, for an action. */
export const datesIn = ({ dueDate, dueAt, startDate, startAt, timeZone }: TaskDates): TaskDates => ({
  dueDate,
  dueAt,
  startDate,
  startAt,
  timeZone,
});

/** What the task and, after a split, the new one repeat by with another rule. The dates completed long ago are missing. */
function expectedRepeats(
  task: StoredTask,
  stored: StoredRepeat | null | undefined,
  { dates, rule }: { dates: TaskDates; rule: RepeatRule | null },
  timeZone: string,
) {
  if (!stored || !task.occurrenceDate) {
    const start = rule && startOfRepeat(rule, task);
    return start ? { task: newRepeat(rule, start) } : {};
  }
  const from = { originalDate: task.occurrenceDate, dates: task };
  const again = startAgain(stored, { from, dates, rule, completed: [] }, timeZone)?.repeat;
  return task.isLater ? { task: endBefore(stored, from, timeZone), made: again } : { task: again };
}

/** The changes to repeating tasks. `useTaskChanges` has them too. */
export function useRepeatChanges(scope: string) {
  const { store, save } = useTasks();
  const context = useDates();
  const { offer } = useUndo();
  /** The tasks of which an occurrence is being skipped. */
  const skipping = useRef(new Set<string>());

  const taskNow = (id: string) => store.getView().tasks.get(id);

  /** Only the server knows how a task is after a change elsewhere, and what a new rule leaves out. False if that failed. */
  async function readAgain(id: string): Promise<boolean> {
    try {
      await store.read(() => fetchTask(id), receiveDetail);
      return true;
    } catch (error) {
      if (error instanceof NotFoundError) store.remove(id);
      return false;
    }
  }

  /** What to say about a change that was not saved, after bringing the page up to date. */
  function explain(id: string, outcome: Refusal, message: string): string {
    if (outcome === "not_found") {
      store.remove(id);
      return TASK_GONE_MESSAGE;
    }
    if (outcome !== "out_of_date") return message;
    void readAgain(id);
    return CHANGED_MESSAGE;
  }

  /** Completes or skips the occurrence that `task` shows. It is offered to undo that once the server says what is next. */
  async function pass(task: StoredTask, state: "completed" | "skipped") {
    const { id, title, occurrenceDate, isLater = false } = task;
    const isCompleted = state === "completed";
    const before = occurrenceDate && beforePassing(store.getView(), id, occurrenceDate);
    if (!before || (isCompleted ? before.task.completing?.includes(occurrenceDate) : skipping.current.has(id))) return;

    const input = { id, occurrenceDate, changeId: uuidv7() };
    const held = new Promise((resolve) => setTimeout(resolve, HELD_MS));
    let answer: SaveResult | undefined;
    if (!isCompleted) skipping.current.add(id);
    const change = passing(id, { occurrenceDate, state, now: new Date(), timeZone: context.timeZone });
    const outcome = await save(change, async () => {
      answer = await (isCompleted ? actions.completeTaskOccurrence(input) : actions.skipTaskOccurrence(input));
      if (isCompleted) await held;
      return answer;
    });
    if (!isCompleted) void held.then(() => skipping.current.delete(id));
    if (outcome !== "saved") {
      const failed = `Could not ${isCompleted ? "complete" : "skip"} “${title}”. Please try again.`;
      store.fail({ scope, message: explain(id, outcome, failed) });
      return;
    }
    if (answer?.status !== "saved" || !answer.task) return;
    const { task: after, made } = answer;
    const shown = taskNow(id);
    // Without a copy, it was over already: another tab was faster, and may have skipped it.
    const wasOver = isCompleted && !made && !after.completedAt;
    if (before.task.repeat && shown && (wasOver || knownRepeat(shown) === undefined)) void readAgain(id);
    const messageOf = isCompleted ? completedMessage : skippedMessage;
    offer({
      message: messageOf(title, task, after, isLater, context),
      undo: async () => {
        const undone = await save(restoring(id, before, made?.id), () => undoTaskDates({ id, changeId: input.changeId }));
        if (undone === "saved") return { ok: true, message: dueAgainMessage(title, task, context) };
        const message = explain(id, undone, UNDO_ERROR_MESSAGE);
        return { ok: false, message: undone === "out_of_date" ? UNDO_LATE_MESSAGE : message };
      },
    });
  }

  /**
   * Whether a change to the rule was saved. If not, `showError` gets the message, and says whether the dialog was still
   * there to show it.
   */
  function finish(id: string, outcome: "saved" | Refusal, showError: (message: string) => boolean, failed = RULE_ERROR_MESSAGE): RuleOutcome["status"] {
    if (outcome === "saved") return "saved";
    const message = explain(id, outcome, failed);
    const isGone = outcome === "not_found";
    if (isGone || !showError(message)) store.fail({ scope, message });
    return isGone ? "gone" : "failed";
  }

  /** The dates and the rule from the occurrence that `task` shows on. If that is a later one, a new task goes on from there. */
  async function changeLater(
    task: StoredTask,
    { dates, rule }: { dates: TaskDates; rule: RepeatRule | null },
    showError: (message: string) => boolean,
    messageOf: (changed: StoredTask | ListedTask) => string,
  ): Promise<RuleOutcome> {
    const { id, title, occurrenceDate } = task;
    const text = rule ? writeRule(rule) : undefined;
    const repeat = knownRepeat(task);
    const newTaskId = task.isLater ? uuidv7() : undefined;
    let answer: SaveResult | undefined;
    const expected = expectedRepeats(task, repeat, { dates, rule }, context.timeZone);
    const outcome = await save(changingRule(id, expected), async () => {
      answer = await (occurrenceDate
        ? actions.changeTaskRepeat({ id, occurrenceDate, ...datesIn(dates), rule: text, ...(newTaskId && { newTaskId }) })
        : actions.startTaskRepeat({ id, rule: text ?? "" }));
      return answer;
    });
    const status = finish(id, outcome, showError);
    if (status !== "saved") return { status };
    void readAgain(id);
    const made = answer?.status === "saved" ? answer.made : null;
    if (made && repeat && occurrenceDate) {
      void readAgain(made.id);
      const last = lastOccurrenceBefore(repeat, { originalDate: occurrenceDate, dates: task }, context.timeZone);
      return { status, newId: made.id, message: splitMessage(title, last?.dates ?? task, made, context) };
    }
    const changed = made ?? (answer?.status === "saved" ? answer.task : undefined);
    return { status, message: changed ? messageOf(changed) : "" };
  }

  /**
   * An open occurrence as it is now, with its repeat, which is read if the browser does not know it. `over` if it was
   * completed, skipped or changed away meanwhile.
   */
  async function occurrenceNow({ id, occurrenceDate }: StoredTask): Promise<OpenOccurrence | "over" | "failed"> {
    const known = taskNow(id);
    if ((!known || knownRepeat(known) === undefined) && !(await readAgain(id))) return taskNow(id) ? "failed" : "over";
    const now = taskNow(id);
    const stored = now && knownRepeat(now);
    const task = now && occurrenceOf(now, occurrenceDate);
    return stored && task ? { task, stored } : "over";
  }

  return {
    occurrenceNow,
    explain,
    readAgain,
    completeOccurrence: (task: StoredTask) => pass(task, "completed"),
    skipOccurrence: (task: StoredTask) => pass(task, "skipped"),
    /**
     * Makes a task repeat or, from the occurrence that `task` shows, repeat in another way. If that is a later one, a new
     * task goes on from there.
     */
    saveRule: (task: StoredTask, rule: RepeatRule, showError: (message: string) => boolean): Promise<RuleOutcome> =>
      changeLater(task, { dates: task, rule }, showError, ({ occurrenceDate: startsOn }) =>
        startsOn ? repeatsMessage(task.title, { rule, startsOn }) : "",
      ),
    /** "This and all later ones". `rule` is only there if the new day needs another one. */
    moveLater: (
      task: StoredTask,
      dates: TaskDates,
      rule: RepeatRule | null,
      showError: (message: string) => boolean,
    ): Promise<RuleOutcome> => changeLater(task, { dates, rule }, showError, () => changedFromMessage(task.title, dates, context)),
    /** "Only this one". */
    async moveOne(task: StoredTask, dates: TaskDates, showError: (message: string) => boolean): Promise<RuleOutcome> {
      const { id, occurrenceDate } = task;
      const repeat = knownRepeat(task);
      if (!repeat || !occurrenceDate) throw new Error("Only an occurrence whose repeat is known can move");
      const today = { date: context.today, timeZone: context.timeZone };
      const expected = { task: moveOnly(repeat, occurrenceDate, dates, today).repeat };
      let answer: SaveResult | undefined;
      const outcome = await save(changingRule(id, expected), async () => {
        answer = await actions.moveTaskOccurrence({ id, occurrenceDate, ...datesIn(dates) });
        return answer;
      });
      const status = finish(id, outcome, showError, DATES_ERROR_MESSAGE);
      if (status !== "saved") return { status };
      void readAgain(id);
      const after = answer?.status === "saved" ? answer.task : undefined;
      const isOther = after && after.occurrenceDate !== repeat.occurrenceDate && after.occurrenceDate !== occurrenceDate;
      const next = isOther ? after : null;
      return { status, message: movedMessage(task, dates, next, context) };
    },
    /** Shows the date picker's question how many moved dates the later ones would lose. `null` if that failed. */
    async countMoved({ id, occurrenceDate }: StoredTask): Promise<number | null> {
      if (!occurrenceDate) return 0;
      try {
        const answer = await actions.countMovedDates({ id, occurrenceDate });
        return answer.status === "counted" ? answer.count : null;
      } catch {
        return null;
      }
    },
    /** Ends the rule before the later occurrence that `task` shows. `last` are the dates of the one before it. */
    async endBefore(task: StoredTask, last: TaskDates): Promise<void> {
      const { id, title, occurrenceDate } = task;
      const repeat = knownRepeat(task);
      if (!repeat || !occurrenceDate) throw new Error("Only a later occurrence can be the end of a repeat");
      const input = { id, occurrenceDate, changeId: uuidv7() };
      const before = beforePassing(store.getView(), id, occurrenceDate);
      const expected = { task: endBefore(repeat, { originalDate: occurrenceDate, dates: task }, context.timeZone) };
      const outcome = await save(changingRule(id, expected), () => actions.endTaskRepeatBefore(input));
      if (outcome !== "saved") return store.fail({ scope, message: explain(id, outcome, `Could not change “${title}”. Please try again.`) });
      if (!before) return;
      offer({
        message: endsMessage(title, last, context),
        undo: async () => {
          const undone = await save(restoring(id, before, undefined), () => undoTaskDates({ id, changeId: input.changeId }));
          if (undone === "saved") return { ok: true, message: `“${title}” repeats as before.` };
          const message = explain(id, undone, UNDO_ERROR_MESSAGE);
          return { ok: false, message: undone === "out_of_date" ? UNDO_LATE_MESSAGE : message };
        },
      });
    },
    /** Keeps the task, with the date of its current occurrence. */
    async stopRepeat({ id, title }: StoredTask, showError: (message: string) => boolean): Promise<RuleOutcome> {
      const outcome = await save(stoppingRepeat(id), () => actions.stopTaskRepeat({ id }));
      const status = finish(id, outcome, showError);
      // It may have moved on in another tab, and keeps the date that it has there.
      if (status === "saved") void readAgain(id);
      return status === "saved" ? { status, message: `“${title}” does not repeat any more.` } : { status };
    },
  };
}
