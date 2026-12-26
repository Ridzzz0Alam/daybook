import { z } from "zod";
import { type Db, getDb } from "@/lib/db/client";
import type { ServiceContext } from "@/lib/service-context";
import { invalidInput, notFound, outOfDate, type OutOfDate, type ServiceResult } from "@/lib/service-result";
import { deleteRepeat, findRepeat, lockTaskRow, saveRepeat } from "../db/repeat-queries";
import { deleteUndo, updateDates } from "../db/schedule-queries";
import { findTaskPlace } from "../db/trash-queries";
import { newRepeat, ruleSchema, startOfRepeat } from "../domain/repeats";
import { dateFields, hasDates, NO_DATES, refuseWrongDates, sameDates, type TaskDates } from "../domain/schedule";
import type { Task } from "../domain/tasks";
import { withLockedTask } from "./locked-task";
import { restoreSnapshot, saveSnapshot } from "./undo-schedule";

const setSchema = z
  .object({ id: z.uuidv7(), ...dateFields, rule: ruleSchema.optional() })
  .superRefine(refuseWrongDates)
  .refine(hasDates, { path: ["dueDate"] });
const changeSchema = z.object({ id: z.uuidv7(), changeId: z.uuidv7() });

/**
 * Gives a task these dates in place of those it had: a start that is left out is gone. An "Undo" from before no longer
 * applies. Subtasks have no dates, so for one this answers `not_found`, as `removeDates` does. A repeating task answers
 * `out_of_date`, because the input does not say which occurrences to change: `moveOccurrence` and
 * `changeLaterOccurrences` do that.
 *
 * With a `rule`, an open task begins to repeat, as in `startRepeat`. A request that arrives again then changes nothing.
 */
export async function setDates(userId: string, input: unknown): Promise<ServiceResult | OutOfDate> {
  const parsed = setSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, rule, ...rest } = parsed.data;
  const dates = { ...NO_DATES, ...rest };
  const start = rule ? startOfRepeat(rule, dates) : null;
  if (rule && !start) return { ok: false, error: "invalid", fields: ["rule"] };
  const repeat = rule && start ? newRepeat(rule, start) : null;

  return withLockedTask<ServiceResult | OutOfDate>(userId, id, async (tx, task) => {
    if (task.parentId) return notFound;
    if (repeat && (await lockTaskRow(tx, userId, id))?.completedAt) return outOfDate;
    const existing = await findRepeat(tx, userId, id);
    if (existing) {
      const isSame = repeat && existing.rule === repeat.rule && existing.startsOn === repeat.startsOn;
      return isSame && start && sameDates(task, start.dates) ? { ok: true } : outOfDate;
    }
    if (repeat && start) await saveRepeat(tx, userId, id, repeat, start.dates);
    else await updateDates(tx, userId, id, dates);
    await deleteUndo(tx, userId, id);
    return { ok: true };
  });
}

/**
 * Removes the due date and the start, and the repeat with them. `changeId` comes from the client, which can give it to
 * `undoDates`. A task without dates stays as it is, so a request that arrives again does not spoil the "Undo" of the first.
 */
export async function removeDates(userId: string, input: unknown, { db = getDb() }: ServiceContext = {}): Promise<ServiceResult> {
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, changeId } = parsed.data;

  const remove = async (tx: Db, task: Task): Promise<ServiceResult> => {
    if (task.parentId) return notFound;
    if (!hasDates(task)) return { ok: true };
    const repeat = (await findRepeat(tx, userId, id)) ?? null;
    await saveSnapshot(tx, userId, task, changeId, { repeat, ticks: null, copyId: null, isFinished: false });
    // A completed occurrence, which does not repeat itself, keeps its original date.
    await updateDates(tx, userId, id, NO_DATES, repeat ? null : undefined);
    if (repeat) await deleteRepeat(tx, userId, id);
    return { ok: true };
  };
  return withLockedTask(userId, id, remove, [], db);
}

/**
 * Puts back what the task was before `changeId`, a call of `removeDates`, `completeOccurrence`, `skipOccurrence` or
 * `endBeforeOccurrence`, and answers with its dates. For a `createTask` with a typed date, this is "Keep as text": the title
 * as it was typed, no date, and no repeat. `out_of_date` if the dates or that title changed since, if the task went to another list or
 * to the trash, if the completed copy was reopened, or if this was undone already.
 */
export async function undoDates(
  userId: string,
  input: unknown,
  { db = getDb() }: ServiceContext = {},
): Promise<ServiceResult<{ dates: TaskDates }> | OutOfDate> {
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, changeId } = parsed.data;

  const result = await withLockedTask<ServiceResult<{ dates: TaskDates }> | OutOfDate>(
    userId,
    id,
    (tx, task) => restoreSnapshot(tx, userId, task, changeId),
    [],
    db,
  );
  const isMissing = !result.ok && result.error === "not_found";
  return isMissing && (await findTaskPlace(db, userId, id)) ? outOfDate : result;
}
