import { and, asc, eq } from "drizzle-orm";
import type { LocalDate } from "@/lib/dates/local-date";
import type { Db } from "@/lib/db/client";
import type { StoredRepeat } from "../domain/repeats";
import type { TaskDates } from "../domain/schedule";
import { liveTask } from "./queries";
import { updateDates } from "./schedule-queries";
import { taskOccurrences, taskRepeats } from "./schedule-schema";
import { tasks } from "./schema";

const repeatOf = (userId: string, taskId: string) => and(eq(taskRepeats.userId, userId), eq(taskRepeats.taskId, taskId));

const occurrencesOf = (userId: string, taskId: string) =>
  and(eq(taskOccurrences.userId, userId), eq(taskOccurrences.taskId, taskId));

export type LockedRow = { completedAt: Date | null; occurrenceDate: LocalDate | null };

/**
 * Locks the row of a task until the transaction ends. Completing a task that does not repeat, reopening and editing take
 * no lock on the list, so only this makes them wait. The caller holds the list's lock already.
 */
export async function lockTaskRow(tx: Db, userId: string, id: string): Promise<LockedRow | undefined> {
  const [row] = await tx
    .select({ completedAt: tasks.completedAt, occurrenceDate: tasks.occurrenceDate })
    .from(tasks)
    .where(liveTask(userId, id))
    .for("no key update");
  return row;
}

/** Nothing if the task does not repeat. */
export async function findRepeat(tx: Db, userId: string, taskId: string): Promise<StoredRepeat | undefined> {
  const [row] = await tx
    .select({
      rule: taskRepeats.rule,
      startsOn: taskRepeats.startsOn,
      clockTime: taskRepeats.clockTime,
      timeZone: taskRepeats.timeZone,
      startDaysBefore: taskRepeats.startDaysBefore,
      startTime: taskRepeats.startTime,
      repeatsFrom: taskRepeats.repeatsFrom,
      occurrenceDate: tasks.occurrenceDate,
    })
    .from(taskRepeats)
    .innerJoin(tasks, and(eq(tasks.id, taskRepeats.taskId), eq(tasks.userId, userId)))
    .where(repeatOf(userId, taskId));
  if (!row) return undefined;
  const { occurrenceDate, clockTime, startTime } = row;
  if (!occurrenceDate) throw new Error("A repeating task has no occurrence date");
  const touched = await tx
    .select({
      originalDate: taskOccurrences.originalDate,
      state: taskOccurrences.state,
      dueDate: taskOccurrences.dueDate,
      dueAt: taskOccurrences.dueAt,
      startDate: taskOccurrences.startDate,
      startAt: taskOccurrences.startAt,
      timeZone: taskOccurrences.timeZone,
    })
    .from(taskOccurrences)
    .where(occurrencesOf(userId, taskId))
    .orderBy(asc(taskOccurrences.originalDate));
  // Postgres gives a time with its seconds.
  const toMinute = (time: string | null) => time && time.slice(0, 5);
  return { ...row, occurrenceDate, clockTime: toMinute(clockTime), startTime: toMinute(startTime), touched };
}

/**
 * Writes the rule, the occurrences and the dates of the current one, in place of what was there. The dates on the task's
 * row follow from the rest, so nothing else may write them for a repeating task (ADR 0014).
 */
export async function saveRepeat(
  tx: Db,
  userId: string,
  taskId: string,
  { touched, occurrenceDate, ...rule }: StoredRepeat,
  dates: TaskDates,
): Promise<void> {
  await updateDates(tx, userId, taskId, dates, occurrenceDate);
  await tx
    .insert(taskRepeats)
    .values({ ...rule, userId, taskId })
    .onConflictDoUpdate({ target: taskRepeats.taskId, set: rule, setWhere: eq(taskRepeats.userId, userId) });
  await tx.delete(taskOccurrences).where(occurrencesOf(userId, taskId));
  if (touched.length > 0) await tx.insert(taskOccurrences).values(touched.map((each) => ({ ...each, userId, taskId })));
}

/** The caller takes care of what is on the task's row. */
export async function deleteRepeat(tx: Db, userId: string, taskId: string): Promise<void> {
  await tx.delete(taskOccurrences).where(occurrencesOf(userId, taskId));
  await tx.delete(taskRepeats).where(repeatOf(userId, taskId));
}
