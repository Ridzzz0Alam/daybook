import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { invalidInput, notFound, outOfDate, type OutOfDate, type ServiceResult } from "@/lib/service-result";
import { deleteUndo, findUndo, saveUndo, updateDates } from "../db/schedule-queries";
import { findTaskPlace } from "../db/trash-queries";
import { dateFields, datesSchema, hasDates, NO_DATES, refuseWrongDates, type TaskDates } from "../domain/schedule";
import { withLockedTask } from "./locked-task";

const setSchema = z
  .object({ id: z.uuidv7(), ...dateFields })
  .superRefine(refuseWrongDates)
  .refine(hasDates, { path: ["dueDate"] });
const changeSchema = z.object({ id: z.uuidv7(), changeId: z.uuidv7() });

/** What a task was before a change. The list is in it because "Undo" does not follow a task to another one. */
const snapshotSchema = z.object({ listId: z.uuidv7(), dates: datesSchema });
type Snapshot = z.infer<typeof snapshotSchema>;

/**
 * Gives a task these dates in place of those it had: a start that is left out is gone. An "Undo" from before no longer
 * applies. Subtasks have no dates, so for one this answers `not_found`, as `removeDates` does.
 */
export async function setDates(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = setSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, ...dates } = parsed.data;

  return withLockedTask<ServiceResult>(userId, id, async (tx, task) => {
    if (task.parentId) return notFound;
    await updateDates(tx, userId, id, dates);
    await deleteUndo(tx, userId, id);
    return { ok: true };
  });
}

/**
 * Removes the due date and the start. `changeId` comes from the client, which can give it to `undoDates`. A task without
 * dates stays as it is, so a request that arrives again does not spoil the "Undo" of the first.
 */
export async function removeDates(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, changeId } = parsed.data;

  return withLockedTask<ServiceResult>(userId, id, async (tx, task) => {
    if (task.parentId) return notFound;
    if (!hasDates(task)) return { ok: true };
    const { listId, dueDate, dueAt, startDate, startAt, timeZone } = task;
    const snapshot: Snapshot = { listId, dates: { dueDate, dueAt, startDate, startAt, timeZone } };
    await saveUndo(tx, userId, id, { changeId, snapshot });
    await updateDates(tx, userId, id, NO_DATES);
    return { ok: true };
  });
}

/**
 * Puts back the dates from before the change `changeId`, and answers with them. `out_of_date` if the dates changed since,
 * if the task went to another list or to the trash, or if this was undone already.
 */
export async function undoDates(
  userId: string,
  input: unknown,
): Promise<ServiceResult<{ dates: TaskDates }> | OutOfDate> {
  const parsed = changeSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, changeId } = parsed.data;

  const result = await withLockedTask<ServiceResult<{ dates: TaskDates }> | OutOfDate>(
    userId,
    id,
    async (tx, task) => {
      const undo = await findUndo(tx, userId, id, changeId);
      const snapshot = snapshotSchema.safeParse(undo?.snapshot);
      if (!snapshot.success || snapshot.data.listId !== task.listId) return outOfDate;
      const { dates } = snapshot.data;
      await updateDates(tx, userId, id, dates);
      await deleteUndo(tx, userId, id);
      return { ok: true, dates };
    },
  );
  const isMissing = !result.ok && result.error === "not_found";
  return isMissing && (await findTaskPlace(getDb(), userId, id)) ? outOfDate : result;
}
