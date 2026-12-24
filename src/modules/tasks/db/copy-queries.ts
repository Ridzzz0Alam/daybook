import { and, eq, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { LocalDate } from "@/lib/dates/local-date";
import type { Db } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import type { TaskDates } from "../domain/schedule";
import { liveTask } from "./queries";
import { tasks, taskTags } from "./schema";

/** When each ticked subtask of a task was ticked. */
export type Tick = { id: string; completedAt: Date };

const subtasksOf = (userId: string, parentId: string) => and(eq(tasks.userId, userId), eq(tasks.parentId, parentId));

const copied = { id: tasks.id, listId: tasks.listId, title: tasks.title, notes: tasks.notes, priority: tasks.priority };

/** Those in the trash too: a subtask that comes back from there must not have the tick of an earlier occurrence. */
export async function lockTicks(tx: Db, userId: string, parentId: string): Promise<Tick[]> {
  const rows = await tx
    .select({ id: tasks.id, completedAt: tasks.completedAt })
    .from(tasks)
    .where(subtasksOf(userId, parentId))
    .for("no key update");
  return rows.flatMap(({ id, completedAt }) => (completedAt ? [{ id, completedAt }] : []));
}

/** Opens every subtask of a task, except that these are ticked. */
export async function replaceTicks(tx: Db, userId: string, parentId: string, ticks: Tick[]): Promise<void> {
  await tx
    .update(tasks)
    .set({ completedAt: null })
    .where(and(subtasksOf(userId, parentId), isNotNull(tasks.completedAt)));
  if (ticks.length === 0) return;
  const ids = sql.param(ticks.map((tick) => tick.id));
  const times = sql.param(ticks.map((tick) => tick.completedAt.toISOString()));
  await tx
    .update(tasks)
    .set({ completedAt: sql`ticked.completed_at` })
    .from(sql`unnest(${ids}::uuid[], ${times}::timestamptz[]) as ticked(id, completed_at)`)
    .where(and(subtasksOf(userId, parentId), sql`${tasks.id} = ticked.id`));
}

/** Completes or reopens the row of a repeating task itself. `completeOpenTask` leaves such a task alone. */
export async function updateCompleted(tx: Db, userId: string, id: string, completedAt: Date | null): Promise<void> {
  await tx.update(tasks).set({ completedAt }).where(liveTask(userId, id));
}

export type CompletedCopy = {
  id: string;
  position: string;
  completedAt: Date;
  occurrenceDate: LocalDate;
  dates: TaskDates;
  /** Subtasks that were ticked keep their time. All others are completed now. */
  ticks: Tick[];
};

/** Copies a task as completed, with its tags and with its subtasks outside the trash. */
export async function insertCopy(tx: Db, userId: string, taskId: string, copy: CompletedCopy): Promise<void> {
  const { ticks, dates, ...row } = copy;
  const [source] = await tx.select({ ...copied, columnId: tasks.columnId }).from(tasks).where(liveTask(userId, taskId));
  if (!source) throw new Error("The task to copy is not there, although its row is locked");
  await tx.insert(tasks).values({ ...source, ...dates, ...row, userId, repeatOf: taskId });

  const subtasks = await tx
    .select({ ...copied, position: tasks.position })
    .from(tasks)
    .where(and(subtasksOf(userId, taskId), isNull(tasks.deletedAt)));
  if (subtasks.length > 0) {
    const tickedAt = new Map(ticks.map((tick) => [tick.id, tick.completedAt]));
    await tx.insert(tasks).values(
      subtasks.map((subtask) => ({
        ...subtask,
        id: uuidv7(),
        userId,
        parentId: copy.id,
        repeatOf: subtask.id,
        completedAt: tickedAt.get(subtask.id) ?? copy.completedAt,
      })),
    );
  }

  // The columns must be in the order of the table.
  await tx.insert(taskTags).select(
    tx
      .select({ tagId: taskTags.tagId, taskId: tasks.id, userId: tasks.userId })
      .from(tasks)
      .innerJoin(taskTags, and(eq(taskTags.taskId, tasks.repeatOf), eq(taskTags.userId, userId)))
      .where(and(eq(tasks.userId, userId), or(eq(tasks.id, copy.id), eq(tasks.parentId, copy.id)))),
  );
}

/** Deletes a completed copy as if it was never made. False if it was reopened, deleted or moved to another list since. */
export async function deleteCopy(
  tx: Db,
  userId: string,
  { id, repeatOf, listId }: { id: string; repeatOf: string; listId: string },
): Promise<boolean> {
  const [copy] = await tx
    .select({ id: tasks.id })
    .from(tasks)
    .where(
      and(liveTask(userId, id), eq(tasks.repeatOf, repeatOf), eq(tasks.listId, listId), isNotNull(tasks.completedAt)),
    )
    .for("update");
  if (!copy) return false;
  await tx.delete(tasks).where(and(eq(tasks.userId, userId), or(eq(tasks.id, id), eq(tasks.parentId, id))));
  return true;
}
