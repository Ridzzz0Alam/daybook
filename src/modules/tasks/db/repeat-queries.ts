import { and, asc, eq, isNull, type SQL, sql } from "drizzle-orm";
import type { LocalDate } from "@/lib/dates/local-date";
import type { Db } from "@/lib/db/client";
import type { StoredRepeat, TouchedOccurrence } from "../domain/repeats";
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

const repeatFields = {
  rule: taskRepeats.rule,
  startsOn: taskRepeats.startsOn,
  clockTime: taskRepeats.clockTime,
  timeZone: taskRepeats.timeZone,
  startDaysBefore: taskRepeats.startDaysBefore,
  startTime: taskRepeats.startTime,
  repeatsFrom: taskRepeats.repeatsFrom,
  occurrenceDate: tasks.occurrenceDate,
};

const touchedFields = {
  originalDate: taskOccurrences.originalDate,
  state: taskOccurrences.state,
  dueDate: taskOccurrences.dueDate,
  dueAt: taskOccurrences.dueAt,
  startDate: taskOccurrences.startDate,
  startAt: taskOccurrences.startAt,
  timeZone: taskOccurrences.timeZone,
};

type RepeatRow = Omit<StoredRepeat, "occurrenceDate" | "touched"> & { occurrenceDate: LocalDate | null };

function toStored(row: RepeatRow, touched: TouchedOccurrence[]): StoredRepeat {
  const { occurrenceDate, clockTime, startTime } = row;
  if (!occurrenceDate) throw new Error("A repeating task has no occurrence date");
  // Postgres gives a time with its seconds.
  const toMinute = (time: string | null) => time && time.slice(0, 5);
  return { ...row, occurrenceDate, clockTime: toMinute(clockTime), startTime: toMinute(startTime), touched };
}

/** Nothing if the task does not repeat. */
export async function findRepeat(tx: Db, userId: string, taskId: string): Promise<StoredRepeat | undefined> {
  const [row] = await tx
    .select(repeatFields)
    .from(taskRepeats)
    .innerJoin(tasks, and(eq(tasks.id, taskRepeats.taskId), eq(tasks.userId, userId)))
    .where(repeatOf(userId, taskId));
  if (!row) return undefined;
  const touched = await tx
    .select(touchedFields)
    .from(taskOccurrences)
    .where(occurrencesOf(userId, taskId))
    .orderBy(asc(taskOccurrences.originalDate));
  return toStored(row, touched);
}

/**
 * What every repeating task outside the trash repeats by, for the calendar. The ids go in an array, so that Postgres looks
 * the rows up by them: `task_occurrences` has no index by user, and of `tasks` it would read the whole table.
 */
export async function findRepeats(db: Db, userId: string): Promise<Map<string, StoredRepeat>> {
  const own = db.select({ id: taskRepeats.taskId }).from(taskRepeats).where(eq(taskRepeats.userId, userId));
  return readRepeats(db, userId, sql`array(${own})`, isNull(tasks.deletedAt));
}

/** The same for these tasks only, in the trash or not. */
export async function findRepeatsOf(db: Db, userId: string, ids: string[]): Promise<Map<string, StoredRepeat>> {
  return readRepeats(db, userId, sql`${sql.param(ids)}::uuid[]`);
}

async function readRepeats(db: Db, userId: string, ids: SQL, which?: SQL): Promise<Map<string, StoredRepeat>> {
  const [rows, occurrences] = await Promise.all([
    db
      .select({ ...repeatFields, taskId: taskRepeats.taskId })
      .from(taskRepeats)
      .innerJoin(tasks, and(eq(tasks.id, taskRepeats.taskId), eq(tasks.userId, userId), which))
      .where(and(eq(taskRepeats.userId, userId), sql`${tasks.id} = any(${ids})`)),
    db
      .select({ ...touchedFields, taskId: taskOccurrences.taskId })
      .from(taskOccurrences)
      .where(and(eq(taskOccurrences.userId, userId), sql`${taskOccurrences.taskId} = any(${ids})`))
      .orderBy(asc(taskOccurrences.originalDate)),
  ]);
  const touched = new Map<string, TouchedOccurrence[]>(rows.map(({ taskId }) => [taskId, []]));
  for (const { taskId, ...occurrence } of occurrences) touched.get(taskId)?.push(occurrence);
  return new Map(rows.map(({ taskId, ...row }) => [taskId, toStored(row, touched.get(taskId) ?? [])]));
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
