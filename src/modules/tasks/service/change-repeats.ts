import { z } from "zod";
import { isValidDate } from "@/lib/dates/local-date";
import { todayIn } from "@/lib/dates/zoned";
import { type Db, getDb } from "@/lib/db/client";
import type { ServiceContext } from "@/lib/service-context";
import {
  invalidInput,
  notFound,
  outOfDate,
  type OutOfDate,
  type ServiceFailure,
  type ServiceResult,
} from "@/lib/service-result";
import { getSettings } from "@/modules/settings/service/settings";
import { detachCopy, findCompletedDates, insertCopy, replaceTicks } from "../db/copy-queries";
import { findListedTask, findTask, findTaskPosition } from "../db/queries";
import { findRepeat, lockTaskRow, saveRepeat } from "../db/repeat-queries";
import { deleteUndo, findUndo } from "../db/schedule-queries";
import { countLostMoves, endBefore, type LaterChange, moveOnly, startAgain } from "../domain/change-repeats";
import {
  findOccurrence,
  type Occurrence,
  ruleSchema,
  seriesOf,
  shapeOf,
  type StoredRepeat,
  type Today,
} from "../domain/repeats";
import { dateFields, hasDates, refuseWrongDates } from "../domain/schedule";
import type { ListedTask, Task } from "../domain/tasks";
import { readListed, withLockedTask } from "./locked-task";
import { saveSnapshot } from "./undo-schedule";

/** `occurrenceDate` is the original date of the occurrence, which says which one it is. */
const occurrence = { id: z.uuidv7(), occurrenceDate: z.string().refine(isValidDate) };
const occurrenceSchema = z.object(occurrence);
const moveSchema = z
  .object({ ...occurrence, ...dateFields })
  .superRefine(refuseWrongDates)
  .refine(hasDates, { path: ["dueDate"] });
const laterSchema = z
  .object({ ...occurrence, ...dateFields, rule: ruleSchema.nullable().default(null), newTaskId: z.uuidv7().optional() })
  .superRefine(refuseWrongDates)
  .refine(hasDates, { path: ["dueDate"] });
const endSchema = z.object({ ...occurrence, changeId: z.uuidv7() });

/** The task as a list shows it after the change. */
type Changed = ServiceResult<{ task: ListedTask }> | OutOfDate;

/** `newTask` has the later occurrences if the task was split. */
type LaterChanged = ServiceResult<{ task: ListedTask; newTask: ListedTask | null }> | OutOfDate;

type Found = {
  task: Task;
  stored: StoredRepeat;
  /** `null` if it is over, or if the rule does not have it. */
  from: Occurrence | null;
  isCurrent: boolean;
  today: Today;
};

/** Runs `work` under the lock on the task's list. `out_of_date` if the task does not repeat, `not_found` for a subtask. */
async function withOccurrence<Result extends { ok: boolean }>(
  userId: string,
  { id, occurrenceDate }: z.infer<typeof occurrenceSchema>,
  work: (tx: Db, found: Found) => Promise<Result>,
  { db, now = new Date() }: ServiceContext = {},
): Promise<Result | ServiceFailure | OutOfDate> {
  // Before the transaction, because it takes a connection of its own.
  const { timeZone } = await getSettings(userId, db);
  const today = { date: todayIn(now, timeZone), timeZone };

  const run = async (tx: Db, task: Task): Promise<Result | ServiceFailure | OutOfDate> => {
    if (task.parentId) return notFound;
    await lockTaskRow(tx, userId, id);
    const stored = await findRepeat(tx, userId, id);
    if (!stored) return outOfDate;
    const found = findOccurrence(seriesOf(stored), occurrenceDate);
    const from = typeof found === "object" ? found : null;
    return work(tx, { task, stored, from, isCurrent: occurrenceDate === stored.occurrenceDate, today });
  };
  return withLockedTask(userId, id, run, [], db);
}

/**
 * "Only this one": gives one open occurrence, the current or a later one, these dates in place of those it had. The rule
 * stays as it is. If another occurrence is the earliest now, the task shows that one, with open subtasks. An "Undo" from
 * before no longer applies. `out_of_date` if the occurrence is over, or if the rule does not have it.
 */
export async function moveOccurrence(userId: string, input: unknown, context?: ServiceContext): Promise<Changed> {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, occurrenceDate, ...dates } = parsed.data;

  const move = async (tx: Db, { stored, from, today }: Found): Promise<Changed> => {
    if (!from) return outOfDate;
    const changed = moveOnly(stored, occurrenceDate, dates, today);
    await saveRepeat(tx, userId, id, changed.repeat, changed.dates);
    // Ticks count for the current occurrence only.
    if (changed.repeat.occurrenceDate !== stored.occurrenceDate) await replaceTicks(tx, userId, id, []);
    await deleteUndo(tx, userId, id);
    return { ok: true, task: await readListed(tx, userId, id) };
  };
  return withOccurrence(userId, parsed.data, move, context);
}

/**
 * "This and all later ones": the rule starts again with these dates at one occurrence. `rule` can be left out, and then
 * stays as it is, with the number of times that are left. A date that it does not have is then `invalid`. Moved dates of
 * later occurrences are lost (`countMovedOccurrences`). An "Undo" from before no longer applies.
 *
 * From the current occurrence, the task itself changes. From a later one, the task ends before it, and a new task with
 * the id `newTaskId` goes on from there, just after it. So `newTaskId` also says whether the client took the occurrence for a
 * later one: if that is wrong, the answer is `out_of_date`. A split that arrives twice is done once.
 */
export async function changeLaterOccurrences(
  userId: string,
  input: unknown,
  context?: ServiceContext,
): Promise<LaterChanged> {
  const parsed = laterSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, occurrenceDate, rule, newTaskId, ...dates } = parsed.data;

  const change = async (tx: Db, { task, stored, from, isCurrent, today }: Found): Promise<LaterChanged> => {
    if (!from) {
      const newTask = newTaskId && (await findListedTask(tx, userId, newTaskId));
      return newTask ? { ok: true, task: await readListed(tx, userId, id), newTask } : outOfDate;
    }
    if (isCurrent === (newTaskId !== undefined)) return outOfDate;

    const firstDay = shapeOf(dates)?.date ?? occurrenceDate;
    const completed = await findCompletedDates(tx, userId, id, firstDay);
    const later: LaterChange = { from, dates, rule, completed };
    const again = startAgain(stored, later, today.timeZone);
    if (!again) return { ok: false, error: "invalid", fields: ["rule"] };

    if (newTaskId) {
      const position = await findTaskPosition(tx, userId, { listId: task.listId, parentId: null }, { place: "after", id });
      if (!position) throw new Error("There is always a place after a task");
      const { occurrenceDate: current } = again.repeat;
      const copy = { id: newTaskId, position, completedAt: null, occurrenceDate: current, dates: again.dates, ticks: [] };
      if (!(await insertCopy(tx, userId, id, copy))) return notFound;
      await detachCopy(tx, userId, newTaskId);
      await saveRepeat(tx, userId, newTaskId, again.repeat, again.dates);
      await saveRepeat(tx, userId, id, endBefore(stored, from, today.timeZone), task);
    } else {
      await saveRepeat(tx, userId, id, again.repeat, again.dates);
      if (again.repeat.occurrenceDate !== again.repeat.startsOn) await replaceTicks(tx, userId, id, []);
    }
    await deleteUndo(tx, userId, id);
    return {
      ok: true,
      task: await readListed(tx, userId, id),
      newTask: newTaskId ? await readListed(tx, userId, newTaskId) : null,
    };
  };
  return withOccurrence(userId, parsed.data, change, context);
}

/**
 * "End before this one": the rule ends before a later occurrence. `changeId` comes from the client, which can give it to
 * `undoDates`. A request that arrives again changes nothing. `out_of_date` for the current occurrence, one that is over, and
 * one that the rule does not have.
 */
export async function endBeforeOccurrence(userId: string, input: unknown, context?: ServiceContext): Promise<Changed> {
  const parsed = endSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, changeId } = parsed.data;

  const end = async (tx: Db, { task, stored, from, isCurrent, today }: Found): Promise<Changed> => {
    const isRepeated = !from && (await findUndo(tx, userId, id, changeId)) !== undefined;
    if (!isRepeated) {
      if (!from || isCurrent) return outOfDate;
      await saveSnapshot(tx, userId, task, changeId, { repeat: stored, ticks: null, copyId: null, isFinished: false });
      await saveRepeat(tx, userId, id, endBefore(stored, from, today.timeZone), task);
    }
    return { ok: true, task: await readListed(tx, userId, id) };
  };
  return withOccurrence(userId, parsed.data, end, context);
}

/**
 * How many occurrences would lose the dates that the user moved them to, if this one and all later ones change. The one
 * that is named does not count. Only reads, for the question on screen.
 */
export async function countMovedOccurrences(
  userId: string,
  input: unknown,
): Promise<ServiceResult<{ count: number }> | OutOfDate> {
  const parsed = occurrenceSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, occurrenceDate } = parsed.data;
  const db = getDb();
  const [task, { timeZone }] = await Promise.all([findTask(db, userId, id), getSettings(userId)]);
  if (!task || task.parentId) return notFound;
  const stored = await findRepeat(db, userId, id);
  if (!stored) return outOfDate;
  const from = findOccurrence(seriesOf(stored), occurrenceDate);
  return typeof from === "object" ? { ok: true, count: countLostMoves(stored, from, timeZone) } : outOfDate;
}
