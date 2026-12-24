import { and, eq } from "drizzle-orm";
import type { LocalDate } from "@/lib/dates/local-date";
import type { Db } from "@/lib/db/client";
import type { TaskDates } from "../domain/schedule";
import { liveTask } from "./queries";
import { scheduleUndos } from "./schedule-schema";
import { tasks } from "./schema";

/** Replaces all dates of a task. The original date of its occurrence stays as it is if it is not given. */
export async function updateDates(
  tx: Db,
  userId: string,
  id: string,
  dates: TaskDates,
  occurrenceDate?: LocalDate | null,
): Promise<void> {
  const { dueDate, dueAt, startDate, startAt, timeZone } = dates;
  await tx
    .update(tasks)
    .set({ dueDate, dueAt, startDate, startAt, timeZone, occurrenceDate })
    .where(liveTask(userId, id));
}

const undoOf = (userId: string, taskId: string) =>
  and(eq(scheduleUndos.userId, userId), eq(scheduleUndos.taskId, taskId));

/** Keeps what "Undo" of this change needs, in place of that of the change before it. */
export async function saveUndo(
  tx: Db,
  userId: string,
  taskId: string,
  undo: { changeId: string; snapshot: unknown },
): Promise<void> {
  const values = { ...undo, createdAt: new Date() };
  await tx
    .insert(scheduleUndos)
    .values({ ...values, userId, taskId })
    .onConflictDoUpdate({ target: scheduleUndos.taskId, set: values, setWhere: eq(scheduleUndos.userId, userId) });
}

/** Nothing if there was a later change. */
export async function findUndo(
  tx: Db,
  userId: string,
  taskId: string,
  changeId: string,
): Promise<{ snapshot: unknown } | undefined> {
  const [row] = await tx
    .select({ snapshot: scheduleUndos.snapshot })
    .from(scheduleUndos)
    .where(and(undoOf(userId, taskId), eq(scheduleUndos.changeId, changeId)));
  return row;
}

export async function deleteUndo(tx: Db, userId: string, taskId: string): Promise<void> {
  await tx.delete(scheduleUndos).where(undoOf(userId, taskId));
}
