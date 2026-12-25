import { z } from "zod";
import { isValidDate } from "@/lib/dates/local-date";
import type { Db } from "@/lib/db/client";
import { outOfDate, type OutOfDate } from "@/lib/service-result";
import { deleteCopy, replaceTicks, updateCompleted } from "../db/copy-queries";
import { deleteRepeat, lockTaskRow, saveRepeat } from "../db/repeat-queries";
import { deleteUndo, findUndo, replaceTitle, saveUndo, updateDates } from "../db/schedule-queries";
import { dateFields, datesSchema, instantSchema, refuseWrongDates, type TaskDates } from "../domain/schedule";
import { type Task, titleSchema } from "../domain/tasks";

const dateSchema = z.string().refine(isValidDate);

/** What a task was before a change. The list is in it because "Undo" does not follow a task to another one. */
const snapshotSchema = z.object({
  listId: z.uuidv7(),
  dates: datesSchema,
  /** `null` if the task did not repeat. */
  repeat: z
    .object({
      rule: z.string(),
      startsOn: dateSchema,
      clockTime: z.string().nullable(),
      timeZone: z.string().nullable(),
      startDaysBefore: z.int().nullable(),
      startTime: z.string().nullable(),
      // Can be the day after the last one that a task can have.
      repeatsFrom: z.iso.date(),
      occurrenceDate: dateSchema,
      touched: z.array(
        z
          .object({ originalDate: dateSchema, state: z.enum(["moved", "skipped", "completed"]), ...dateFields })
          .superRefine(refuseWrongDates),
      ),
    })
    .nullable()
    .default(null),
  /** The ticked subtasks, or `null` if the change left the subtasks alone. */
  ticks: z.array(z.object({ id: z.uuidv7(), completedAt: instantSchema })).nullable().default(null),
  /** The completed copy that the change made. */
  copyId: z.uuidv7().nullable().default(null),
  /** Whether the change completed the repeating task itself, because no occurrence was left. */
  isFinished: z.boolean().default(false),
  /** For a new task with a typed date: the title as it was typed, and the one without the date, which the task got. */
  titles: z.object({ typed: titleSchema, saved: titleSchema }).optional(),
});

export type Snapshot = z.infer<typeof snapshotSchema>;

/*
 * For the services that change dates. The caller has opened the transaction and holds the lock on the task's list.
 */

/** Keeps what the task is now, before the change `changeId`, in place of the snapshot of an earlier change. */
export async function saveSnapshot(
  tx: Db,
  userId: string,
  task: Task,
  changeId: string,
  rest: Omit<Snapshot, "listId" | "dates">,
): Promise<void> {
  const { listId, dueDate, dueAt, startDate, startAt, timeZone } = task;
  const snapshot: Snapshot = { ...rest, listId, dates: { dueDate, dueAt, startDate, startAt, timeZone } };
  await saveUndo(tx, userId, task.id, { changeId, snapshot });
}

/**
 * Puts back everything that the change `changeId` did, and answers with the dates. `out_of_date` if there was a later
 * change of dates, if the task is in another list, if it or its completed copy was completed or reopened since, or if the
 * change was about the title too and that is another one now.
 */
export async function restoreSnapshot(
  tx: Db,
  userId: string,
  task: Task,
  changeId: string,
): Promise<{ ok: true; dates: TaskDates } | OutOfDate> {
  const { id, listId } = task;
  const undo = await findUndo(tx, userId, id, changeId);
  const snapshot = snapshotSchema.safeParse(undo?.snapshot);
  if (!snapshot.success || snapshot.data.listId !== listId) return outOfDate;
  const { dates, repeat, ticks, copyId, isFinished, titles } = snapshot.data;

  if (repeat) {
    const row = await lockTaskRow(tx, userId, id);
    // Reopening a finished one clears its occurrence date, so completing it again does not look the same.
    const isUnchanged = isFinished
      ? row?.completedAt && row.occurrenceDate === repeat.occurrenceDate
      : row && !row.completedAt;
    if (!isUnchanged) return outOfDate;
    if (copyId && !(await deleteCopy(tx, userId, { id: copyId, repeatOf: id, listId }))) return outOfDate;
    await saveRepeat(tx, userId, id, repeat, dates);
    if (isFinished) await updateCompleted(tx, userId, id, null);
  } else {
    if (titles && !(await replaceTitle(tx, userId, id, { from: titles.saved, to: titles.typed }))) return outOfDate;
    // The date that was typed can have been the first one of a repeat.
    if (titles) await deleteRepeat(tx, userId, id);
    await updateDates(tx, userId, id, dates, titles ? null : undefined);
  }
  if (ticks) await replaceTicks(tx, userId, id, ticks);
  await deleteUndo(tx, userId, id);
  return { ok: true, dates };
}
