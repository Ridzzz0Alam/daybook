import { and, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import type { Priority } from "../domain/tasks";
import { tasks, taskTags } from "./schema";

/*
 * For sync. Unlike the queries for the screen, these also change and give what is in the trash.
 */

type Clocks = Readonly<Record<string, string>>;

const own = (userId: string, id: string) => and(eq(tasks.userId, userId), eq(tasks.id, id));

const withSubtasks = (userId: string, id: string) =>
  and(eq(tasks.userId, userId), or(eq(tasks.id, id), eq(tasks.parentId, id)));

export async function lockTaskClocks(tx: Db, userId: string, id: string): Promise<Clocks | undefined> {
  const [row] = await tx.select({ clocks: tasks.fieldClocks }).from(tasks).where(own(userId, id)).for("no key update");
  return row?.clocks;
}

export async function findSyncedTask(tx: Db, userId: string, id: string) {
  const [row] = await tx
    .select({
      listId: tasks.listId,
      parentId: tasks.parentId,
      completedAt: tasks.completedAt,
      deletedAt: tasks.deletedAt,
      deletionId: tasks.deletionId,
      notes: tasks.notes,
      clocks: tasks.fieldClocks,
    })
    .from(tasks)
    .where(own(userId, id));
  return row;
}

type Change = {
  fieldClocks?: Clocks;
  title?: string;
  notes?: string;
  priority?: Priority;
  listId?: string;
  columnId?: string | null;
  position?: string;
  completedAt?: Date;
  deletedAt?: Date | null;
  deletionId?: string | null;
};

export async function updateSyncedTask(tx: Db, userId: string, id: string, change: Change): Promise<void> {
  await tx.update(tasks).set(change).where(own(userId, id));
}

/** The clocks with these keys set to `hlc`, except those that are later already. The clocks sort as text, by byte. */
const laterClocks = (keys: string[], hlc: string) =>
  sql`${tasks.fieldClocks} || (select coalesce(jsonb_object_agg(key, ${hlc}::text), '{}') from unnest(${sql.param(keys)}::text[]) as key where coalesce(${tasks.fieldClocks} ->> key, '') collate "C" < ${hlc})`;

/** Gives the clock of a change to what the server changed because of it. */
export async function stampTasks(tx: Db, userId: string, ids: string[], keys: string[], hlc: string): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .update(tasks)
    .set({ fieldClocks: laterClocks(keys, hlc) })
    .where(and(eq(tasks.userId, userId), inArray(tasks.id, ids)));
}

/** The same for everything that is in the trash with the item `deletionId`. */
export async function stampTrashedWith(tx: Db, userId: string, deletionId: string, hlc: string): Promise<void> {
  await tx
    .update(tasks)
    .set({ fieldClocks: laterClocks(["trash"], hlc) })
    .where(and(eq(tasks.userId, userId), isNotNull(tasks.deletedAt), eq(tasks.deletionId, deletionId)));
}

/**
 * Completes the open subtasks of a task, except those that were reopened later than `hlc`. If the task is in the trash, those that went there
 * with it: `deletionId` is that of the task.
 */
export async function completeSubtasksAt(
  tx: Db,
  userId: string,
  parentId: string,
  { at, hlc, deletionId }: { at: Date; hlc: string; deletionId: string | null },
): Promise<void> {
  await tx
    .update(tasks)
    .set({ completedAt: at, fieldClocks: laterClocks(["completed"], hlc) })
    .where(
      and(
        eq(tasks.userId, userId),
        eq(tasks.parentId, parentId),
        isNull(tasks.completedAt),
        deletionId ? eq(tasks.deletionId, deletionId) : isNull(tasks.deletionId),
        sql`coalesce(${tasks.fieldClocks} ->> 'completed', '') collate "C" < ${hlc}`,
      ),
    );
}

/** Makes a task that went to the trash with something else one that the user put there, with its subtasks. */
export async function splitFromTrash(tx: Db, userId: string, id: string, deletionId: string): Promise<void> {
  await tx
    .update(tasks)
    .set({ deletionId: id })
    .where(and(withSubtasks(userId, id), isNotNull(tasks.deletedAt), eq(tasks.deletionId, deletionId)));
}

/** A task and its subtasks: when each was completed. */
export async function findCompletedTimes(tx: Db, userId: string, id: string): Promise<Map<string, number | null>> {
  const rows = await tx
    .select({ id: tasks.id, completedAt: tasks.completedAt })
    .from(tasks)
    .where(withSubtasks(userId, id));
  return new Map(rows.map((row) => [row.id, row.completedAt?.getTime() ?? null]));
}

export async function readTasks(db: Db, userId: string, ids: string[]) {
  const [rows, tagged] = await Promise.all([
    db
      .select({
        id: tasks.id,
        title: tasks.title,
        notes: tasks.notes,
        priority: tasks.priority,
        listId: tasks.listId,
        parentId: tasks.parentId,
        columnId: tasks.columnId,
        position: tasks.position,
        completedAt: tasks.completedAt,
        dueDate: tasks.dueDate,
        dueAt: tasks.dueAt,
        startDate: tasks.startDate,
        startAt: tasks.startAt,
        timeZone: tasks.timeZone,
        occurrenceDate: tasks.occurrenceDate,
        repeatOf: tasks.repeatOf,
        deletedAt: tasks.deletedAt,
        deletionId: tasks.deletionId,
        clocks: tasks.fieldClocks,
      })
      .from(tasks)
      .where(and(eq(tasks.userId, userId), inArray(tasks.id, ids))),
    db
      .select({ taskId: taskTags.taskId, tagId: taskTags.tagId })
      .from(taskTags)
      .where(and(eq(taskTags.userId, userId), inArray(taskTags.taskId, ids))),
  ]);
  const tags = new Map<string, Record<string, true>>();
  for (const { taskId, tagId } of tagged) tags.set(taskId, { ...tags.get(taskId), [tagId]: true });
  return rows.map((row) => ({ ...row, tags: tags.get(row.id) ?? {} }));
}
