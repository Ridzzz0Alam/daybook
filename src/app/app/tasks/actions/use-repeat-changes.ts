"use client";

import { useRef } from "react";
import { uuidv7 } from "@/lib/ids/uuidv7";
import type { RepeatRule } from "@/modules/recurrence/domain/rule";
import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { endBefore, startAgain } from "@/modules/tasks/domain/change-repeats";
import { lastOccurrenceBefore } from "@/modules/tasks/domain/later-occurrences";
import { startOfRepeat, type StoredRepeat } from "@/modules/tasks/domain/repeats";
import { useDates } from "../../dates/dates-provider";
import { completedMessage, dueAgainMessage, repeatsMessage, skippedMessage, splitMessage } from "../../repeats/repeat-text";
import { useUndo } from "../../shell/undo";
import { undoTaskDates } from "./actions";
import { fetchTask, NotFoundError } from "../store/api";
import { receiveDetail } from "../store/receive";
import * as actions from "./repeat-actions";
import { beforePassing, changingRule, knownRepeat, passing, restoring, stoppingRepeat } from "../store/repeat-state";
import type { SaveResult } from "./save-result";
import type { StoredTask } from "../store/task-state";
import { useTasks } from "../store/tasks-provider";

export const TASK_GONE_MESSAGE = "That task no longer exists.";
const CHANGED_MESSAGE = "This repeating task changed meanwhile. Please try again.";
const UNDO_LATE_MESSAGE = "Could not undo: the task changed since.";
const UNDO_ERROR_MESSAGE = "Could not undo. Please try again.";
const RULE_ERROR_MESSAGE = "Could not save the repeat. Please try again.";

/** How long the box of a completed occurrence stays checked at least. A double click must not complete two of them. */
const HELD_MS = 600;

type Refusal = Exclude<Awaited<ReturnType<ReturnType<typeof useTasks>["save"]>>, "saved">;

/** For the dialog to say `message`. `newId` is the task with the later occurrences after a split. */
export type SavedRule = { status: "saved"; message: string; newId?: string };
/** Answers to a dialog that stays open until its change is saved. */
export type RuleOutcome = SavedRule | { status: "gone" | "failed" };

/** What the task and, after a split, the new one repeat by with another rule. The dates completed long ago are missing. */
function expectedRepeats(task: StoredTask, stored: StoredRepeat | null | undefined, rule: RepeatRule, timeZone: string) {
  if (!stored || !task.occurrenceDate) {
    const start = startOfRepeat(rule, task);
    if (!start) return {};
    const { startsOn, shape } = start;
    return { task: { rule: writeRule(rule), startsOn, ...shape, repeatsFrom: startsOn, occurrenceDate: startsOn, touched: [] } };
  }
  const from = { originalDate: task.occurrenceDate, dates: task };
  const again = startAgain(stored, { from, dates: task, rule, completed: [] }, timeZone)?.repeat;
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
  function finish(id: string, outcome: "saved" | Refusal, showError: (message: string) => boolean): RuleOutcome["status"] {
    if (outcome === "saved") return "saved";
    const message = explain(id, outcome, RULE_ERROR_MESSAGE);
    const isGone = outcome === "not_found";
    if (isGone || !showError(message)) store.fail({ scope, message });
    return isGone ? "gone" : "failed";
  }

  return {
    explain,
    readAgain,
    completeOccurrence: (task: StoredTask) => pass(task, "completed"),
    skipOccurrence: (task: StoredTask) => pass(task, "skipped"),
    /**
     * Makes a task repeat or, from the occurrence that `task` shows, repeat in another way. If that is a later one, a new
     * task goes on from there.
     */
    async saveRule(task: StoredTask, rule: RepeatRule, showError: (message: string) => boolean): Promise<RuleOutcome> {
      const { id, title, occurrenceDate, dueDate, dueAt, startDate, startAt, timeZone } = task;
      const text = writeRule(rule);
      const repeat = knownRepeat(task);
      const newTaskId = task.isLater ? uuidv7() : undefined;
      let answer: SaveResult | undefined;
      const outcome = await save(changingRule(id, expectedRepeats(task, repeat, rule, context.timeZone)), async () => {
        answer = await (occurrenceDate
          ? actions.changeTaskRepeat({
              id,
              occurrenceDate,
              dueDate,
              dueAt,
              startDate,
              startAt,
              timeZone,
              rule: text,
              ...(newTaskId && { newTaskId }),
            })
          : actions.startTaskRepeat({ id, rule: text }));
        return answer;
      });
      const status = finish(id, outcome, showError);
      if (status !== "saved") return { status };
      void readAgain(id);
      const made = answer?.status === "saved" ? answer.made : null;
      const changed = made ?? (answer?.status === "saved" ? answer.task : undefined);
      if (made && repeat && occurrenceDate) {
        void readAgain(made.id);
        const last = lastOccurrenceBefore(repeat, { originalDate: occurrenceDate, dates: task }, context.timeZone);
        return { status, newId: made.id, message: splitMessage(title, last?.dates ?? task, made, context) };
      }
      const startsOn = changed?.occurrenceDate;
      return { status, message: startsOn ? repeatsMessage(title, { rule, startsOn }) : "" };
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
