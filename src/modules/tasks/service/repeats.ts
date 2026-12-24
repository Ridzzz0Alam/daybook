import { z } from "zod";
import { isValidDate } from "@/lib/dates/local-date";
import { todayIn } from "@/lib/dates/zoned";
import type { Db } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { invalidInput, notFound, outOfDate, type OutOfDate, type ServiceResult } from "@/lib/service-result";
import { parseRule, writeRule } from "@/modules/recurrence/domain/rule-text";
import { getSettings } from "@/modules/settings/service/settings";
import { insertCopy, lockTicks, replaceTicks, updateCompleted } from "../db/copy-queries";
import { completeOpenSubtasks, findListedTask, findTaskPosition } from "../db/queries";
import { deleteRepeat, findRepeat, lockTaskRow, saveRepeat } from "../db/repeat-queries";
import { deleteUndo, updateDates } from "../db/schedule-queries";
import { findOccurrence, moveOn, seriesOf, startOfRepeat, withOver } from "../domain/repeats";
import type { ListedTask, Task } from "../domain/tasks";
import { withLockedTask } from "./locked-task";
import { saveSnapshot } from "./undo-schedule";

const ruleSchema = z.string().transform((text, context) => {
  const parsed = parseRule(text);
  if (parsed.ok) return parsed.rule;
  context.addIssue({ code: "custom", message: "Unsupported rule" });
  return z.NEVER;
});
const startSchema = z.object({ id: z.uuidv7(), rule: ruleSchema });
const idSchema = z.object({ id: z.uuidv7() });
const occurrenceSchema = z.object({
  id: z.uuidv7(),
  /** The original date of the occurrence, which says which one it is. */
  occurrenceDate: z.string().refine(isValidDate),
  /** From the client, which can give it to `undoDates`. */
  changeId: z.uuidv7(),
});

/** The task as a list shows it after the change. */
type Changed = ServiceResult<{ task: ListedTask }> | OutOfDate;

/** `copy` is the completed task that was made, or `null` if there was no need for one. */
type Completed = ServiceResult<{ task: ListedTask; copy: ListedTask | null }> | OutOfDate;

async function readListed(tx: Db, userId: string, id: string): Promise<ListedTask> {
  const task = await findListedTask(tx, userId, id);
  if (!task) throw new Error("A task is missing right after changing it");
  return task;
}

/**
 * Makes an open task with a due date repeat. If that date does not fit the rule, it moves to the first one that does.
 * Doing it again changes nothing. A task that repeats in another way answers `out_of_date`, and a subtask `not_found`.
 */
export async function startRepeat(userId: string, input: unknown): Promise<Changed> {
  const parsed = startSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id } = parsed.data;
  const rule = writeRule(parsed.data.rule);

  return withLockedTask<Changed>(userId, id, async (tx, task) => {
    if (task.parentId) return notFound;
    if ((await lockTaskRow(tx, userId, id))?.completedAt) return outOfDate;
    const existing = await findRepeat(tx, userId, id);
    if (existing && existing.rule !== rule) return outOfDate;
    if (!existing) {
      const start = startOfRepeat(parsed.data.rule, task);
      if (!start) return { ok: false, error: "invalid", fields: [task.dueDate || task.dueAt ? "rule" : "dueDate"] };
      const { startsOn, clockTime, dates } = start;
      const repeat = { rule, startsOn, clockTime, repeatsFrom: startsOn, occurrenceDate: startsOn, touched: [] };
      await saveRepeat(tx, userId, id, repeat, dates);
      await deleteUndo(tx, userId, id);
    }
    return { ok: true, task: await readListed(tx, userId, id) };
  });
}

/** Keeps the task with the dates of its current occurrence, and its completed copies. Does nothing if it does not repeat. */
export async function removeRepeat(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id } = parsed.data;

  return withLockedTask<ServiceResult>(userId, id, async (tx, task) => {
    if (task.parentId) return notFound;
    if (!(await findRepeat(tx, userId, id))) return { ok: true };
    await updateDates(tx, userId, id, task, null);
    await deleteRepeat(tx, userId, id);
    await deleteUndo(tx, userId, id);
    return { ok: true };
  });
}

/**
 * Completes one occurrence. It becomes a completed copy just before the task. If it is the current one, the task moves on
 * with open subtasks; if nothing is left, the task itself is completed instead. An occurrence that is over already
 * changes nothing. `out_of_date` if the task does not repeat, or not on that date.
 */
export async function completeOccurrence(userId: string, input: unknown): Promise<Completed> {
  return passOccurrence(userId, input, "completed");
}

/** The same without a copy: passes over one occurrence. */
export async function skipOccurrence(userId: string, input: unknown): Promise<Changed> {
  const result = await passOccurrence(userId, input, "skipped");
  return result.ok ? { ok: true, task: result.task } : result;
}

async function passOccurrence(userId: string, input: unknown, state: "completed" | "skipped"): Promise<Completed> {
  const parsed = occurrenceSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, occurrenceDate, changeId } = parsed.data;
  const now = new Date();
  // Before the transaction, because it takes a connection of its own.
  const { timeZone } = await getSettings(userId);
  const today = { date: todayIn(now, timeZone), timeZone };

  return withLockedTask<Completed>(userId, id, async (tx, task) => {
    if (task.parentId) return notFound;
    const answer = async (copyId: string | null): Promise<Completed> => ({
      ok: true,
      task: await readListed(tx, userId, id),
      copy: copyId ? await readListed(tx, userId, copyId) : null,
    });

    const row = await lockTaskRow(tx, userId, id);
    const repeat = await findRepeat(tx, userId, id);
    if (!repeat) return row?.completedAt ? answer(null) : outOfDate;
    const series = seriesOf(repeat, task);
    const found = findOccurrence(series, occurrenceDate);
    if (found === "unknown") return outOfDate;
    if (found === "over") return answer(null);

    const isCurrent = occurrenceDate === repeat.occurrenceDate;
    const after = isCurrent ? moveOn(series, occurrenceDate, state, today) : null;
    const isFinished = after !== null && !after.next;
    const copyId = state === "completed" && !isFinished ? uuidv7() : null;
    // Ticks count for the current occurrence only.
    const ticks = isCurrent ? await lockTicks(tx, userId, id) : null;
    await saveSnapshot(tx, userId, task, changeId, { repeat, ticks, copyId, isFinished });

    if (copyId) {
      const position = await positionBefore(tx, userId, task);
      const { dates } = found;
      await insertCopy(tx, userId, id, { id: copyId, position, completedAt: now, occurrenceDate, dates, ticks: ticks ?? [] });
    }
    if (!after) {
      await saveRepeat(tx, userId, id, { ...repeat, touched: withOver(series, occurrenceDate, state) }, task);
    } else if (after.next) {
      const { next, repeatsFrom, touched } = after;
      await saveRepeat(tx, userId, id, { ...repeat, repeatsFrom, touched, occurrenceDate: next.originalDate }, next.dates);
      await replaceTicks(tx, userId, id, []);
    } else {
      await updateCompleted(tx, userId, id, now);
      await completeOpenSubtasks(tx, userId, id, now);
      await deleteRepeat(tx, userId, id);
    }
    return answer(copyId);
  });
}

async function positionBefore(tx: Db, userId: string, { id, listId }: Task): Promise<string> {
  const position = await findTaskPosition(tx, userId, { listId, parentId: null }, { place: "before", id });
  if (!position) throw new Error("There is always a place before a task");
  return position;
}
