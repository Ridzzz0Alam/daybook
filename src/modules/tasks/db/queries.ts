import { and, asc, count, desc, eq, gt, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/lib/db/client";
import { findPosition, type MoveTarget } from "@/lib/db/ordering";
import type { TaskDates } from "../domain/schedule";
import type { ListedTask, Priority, Task, TaskDetail } from "../domain/tasks";
import { tasks, taskTags } from "./schema";

const taskFields = (userId: string) => ({
  id: tasks.id,
  listId: tasks.listId,
  parentId: tasks.parentId,
  columnId: tasks.columnId,
  title: tasks.title,
  priority: tasks.priority,
  position: tasks.position,
  completedAt: tasks.completedAt,
  dueDate: tasks.dueDate,
  dueAt: tasks.dueAt,
  startDate: tasks.startDate,
  startAt: tasks.startAt,
  timeZone: tasks.timeZone,
  occurrenceDate: tasks.occurrenceDate,
  repeatOf: tasks.repeatOf,
  tagIds: sql<string[]>`array(select ${taskTags.tagId} from ${taskTags} where ${taskTags.taskId} = ${tasks.id} and ${taskTags.userId} = ${userId} order by ${taskTags.tagId})`,
});

/** The tasks that share one order: a list's own tasks, or the subtasks of one task. */
export type TaskGroup = { listId: string; parentId: string | null };

export function liveTask(userId: string, id: string) {
  return and(eq(tasks.userId, userId), eq(tasks.id, id), isNull(tasks.deletedAt));
}

/** The tasks themselves, without subtasks and without the trash. */
export function listTasks(userId: string, listId: string) {
  return and(eq(tasks.userId, userId), eq(tasks.listId, listId), isNull(tasks.deletedAt), isNull(tasks.parentId));
}

function inColumn(columnId: string | null | undefined) {
  if (columnId === undefined) return undefined;
  return columnId ? eq(tasks.columnId, columnId) : isNull(tasks.columnId);
}

/** Each task on a page with the counts of its subtasks, which Postgres looks up for the rows of that page only. */
export function selectListed(db: Db, userId: string) {
  const subtasks = alias(tasks, "subtasks");
  const progress = db
    .select({
      total: count().as("total"),
      completed: count(subtasks.completedAt).as("completed"),
    })
    .from(subtasks)
    .where(and(eq(subtasks.userId, userId), eq(subtasks.parentId, tasks.id), isNull(subtasks.deletedAt)))
    .as("progress");
  return db
    .select({ ...taskFields(userId), subtaskCount: progress.total, completedSubtaskCount: progress.completed })
    .from(tasks)
    .crossJoinLateral(progress);
}

/** One task or subtask that is not in the trash. */
export async function findTask(db: Db, userId: string, id: string): Promise<Task | undefined> {
  const [row] = await db.select(taskFields(userId)).from(tasks).where(liveTask(userId, id));
  return row;
}

/** The same, with the counts of its subtasks. */
export async function findListedTask(db: Db, userId: string, id: string): Promise<ListedTask | undefined> {
  const [row] = await selectListed(db, userId).where(liveTask(userId, id));
  return row;
}

export async function findTaskDetail(db: Db, userId: string, id: string): Promise<TaskDetail | undefined> {
  const parents = alias(tasks, "parents");
  const [row] = await db
    .select({ ...taskFields(userId), notes: tasks.notes, parentTitle: parents.title })
    .from(tasks)
    .leftJoin(parents, and(eq(parents.id, tasks.parentId), eq(parents.userId, userId), isNull(parents.deletedAt)))
    .where(liveTask(userId, id));
  return row;
}

/** Open and completed subtasks, in order. */
export async function findSubtasks(db: Db, userId: string, parentId: string): Promise<Task[]> {
  return db
    .select(taskFields(userId))
    .from(tasks)
    .where(and(eq(tasks.userId, userId), eq(tasks.parentId, parentId), isNull(tasks.deletedAt)))
    .orderBy(asc(tasks.position), asc(tasks.id));
}

/** With `columnId`, only those in that board column, or in none for `null`. */
export async function findOpenTasks(
  db: Db,
  userId: string,
  { listId, columnId }: { listId: string; columnId?: string | null },
  after: { position: string; id: string } | undefined,
  limit: number,
): Promise<ListedTask[]> {
  const rest = after && sql`(${tasks.position}, ${tasks.id}) > (${after.position}, ${after.id})`;
  return selectListed(db, userId)
    .where(and(listTasks(userId, listId), isNull(tasks.completedAt), inColumn(columnId), rest))
    .orderBy(asc(tasks.position), asc(tasks.id))
    .limit(limit);
}

/** Most recently completed first. */
export async function findCompletedTasks(
  db: Db,
  userId: string,
  listId: string,
  after: { completedAt: Date; id: string } | undefined,
  limit: number,
): Promise<ListedTask[]> {
  // `completed_at` goes down and `id` goes up, so one row comparison cannot say this. The first condition is implied by
  // the second, and is there because Postgres can use it to start in the middle of the index.
  const rest =
    after &&
    and(
      lte(tasks.completedAt, after.completedAt),
      or(lt(tasks.completedAt, after.completedAt), gt(tasks.id, after.id)),
    );
  return selectListed(db, userId)
    .where(and(listTasks(userId, listId), isNotNull(tasks.completedAt), rest))
    .orderBy(desc(tasks.completedAt), asc(tasks.id))
    .limit(limit);
}

/** Open tasks of every list, without subtasks. A list without any is left out. */
export async function countOpenByList(db: Db, userId: string): Promise<{ listId: string; count: number }[]> {
  return db
    .select({ listId: tasks.listId, count: count() })
    .from(tasks)
    .where(
      and(eq(tasks.userId, userId), isNull(tasks.completedAt), isNull(tasks.deletedAt), isNull(tasks.parentId)),
    )
    .groupBy(tasks.listId);
}

export async function countCompleted(db: Db, userId: string, listId: string): Promise<number> {
  const [row] = await db
    .select({ count: count() })
    .from(tasks)
    .where(and(listTasks(userId, listId), isNotNull(tasks.completedAt)));
  return row?.count ?? 0;
}

/** Returns nothing if the id is taken, by this user or another. */
export async function insertTask(
  tx: Db,
  userId: string,
  task: TaskGroup & Partial<TaskDates> & { id: string; title: string; position: string; columnId?: string | null },
): Promise<Task | undefined> {
  const [row] = await tx
    .insert(tasks)
    .values({ ...task, userId })
    .onConflictDoNothing({ target: tasks.id })
    .returning(taskFields(userId));
  return row;
}

export async function updateTask(
  db: Db,
  userId: string,
  id: string,
  change: { title?: string; notes?: string; priority?: Priority } | { position: string; columnId?: string | null },
): Promise<boolean> {
  const rows = await db.update(tasks).set(change).where(liveTask(userId, id)).returning({ id: tasks.id });
  return rows.length > 0;
}

/** The key for a place in a group's order. Completed and deleted tasks keep their places in it. */
export function findTaskPosition(tx: Db, userId: string, group: TaskGroup, target: MoveTarget, movingId?: string) {
  return findPosition(
    tx,
    {
      table: tasks,
      id: tasks.id,
      position: tasks.position,
      all: and(
        eq(tasks.userId, userId),
        eq(tasks.listId, group.listId),
        group.parentId ? eq(tasks.parentId, group.parentId) : isNull(tasks.parentId),
      ),
      visible: isNull(tasks.deletedAt),
    },
    target,
    movingId,
  );
}

/** Moves the row of one task to another list. It leaves its board column, which belongs to the old list. */
export async function updateTaskList(
  tx: Db,
  userId: string,
  id: string,
  to: { listId: string; position: string },
): Promise<void> {
  await tx
    .update(tasks)
    .set({ ...to, columnId: null })
    .where(liveTask(userId, id));
}

/** Subtasks follow their parent, those in the trash too: a subtask is always in its parent's list. */
export async function updateSubtasksList(tx: Db, userId: string, parentId: string, listId: string): Promise<void> {
  await tx
    .update(tasks)
    .set({ listId, columnId: null })
    .where(and(eq(tasks.userId, userId), eq(tasks.parentId, parentId)));
}

/**
 * Completes a task that is open and does not repeat: an open task has an `occurrence_date` only if it repeats. False if it
 * already was completed, or is not there.
 */
export async function completeOpenTask(tx: Db, userId: string, id: string, completedAt: Date): Promise<boolean> {
  const rows = await tx
    .update(tasks)
    .set({ completedAt })
    .where(and(liveTask(userId, id), isNull(tasks.completedAt), isNull(tasks.occurrenceDate)))
    .returning({ id: tasks.id });
  return rows.length > 0;
}

export async function completeOpenSubtasks(tx: Db, userId: string, parentId: string, completedAt: Date): Promise<void> {
  await tx
    .update(tasks)
    .set({ completedAt })
    .where(
      and(
        eq(tasks.userId, userId),
        eq(tasks.parentId, parentId),
        isNull(tasks.completedAt),
        isNull(tasks.deletedAt),
      ),
    );
}

/**
 * True if the task is open now, also when it already was. A completed occurrence becomes an ordinary task, and so do its
 * subtasks: otherwise tag pages and search would still leave them out.
 */
export async function reopenTaskRow(tx: Db, userId: string, id: string, alsoInTrash = false): Promise<boolean> {
  const rows = await tx
    .update(tasks)
    .set({
      completedAt: null,
      // One that is open already may be a repeating task, which needs it.
      occurrenceDate: sql`case when ${tasks.completedAt} is null then ${tasks.occurrenceDate} end`,
      // A subtask still belongs to its copy.
      repeatOf: sql`case when ${tasks.parentId} is not null then ${tasks.repeatOf} end`,
    })
    .where(alsoInTrash ? and(eq(tasks.userId, userId), eq(tasks.id, id)) : liveTask(userId, id))
    .returning({ id: tasks.id });
  if (rows.length === 0) return false;
  await tx
    .update(tasks)
    .set({ repeatOf: null })
    .where(and(eq(tasks.userId, userId), eq(tasks.parentId, id), isNotNull(tasks.repeatOf)));
  return true;
}
