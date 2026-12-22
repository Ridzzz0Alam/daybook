import { and, asc, desc, eq, gt, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { findPosition, type MoveTarget } from "@/lib/db/ordering";
import type { Priority, Task, TaskDetail } from "../domain/tasks";
import { tasks } from "./schema";

const taskFields = {
  id: tasks.id,
  listId: tasks.listId,
  parentId: tasks.parentId,
  title: tasks.title,
  priority: tasks.priority,
  position: tasks.position,
  completedAt: tasks.completedAt,
};

/** The tasks that share one order: a list's own tasks, or the subtasks of one task. */
export type TaskGroup = { listId: string; parentId: string | null };

function liveTask(userId: string, id: string) {
  return and(eq(tasks.userId, userId), eq(tasks.id, id), isNull(tasks.deletedAt));
}

function listTasks(userId: string, listId: string) {
  return and(eq(tasks.userId, userId), eq(tasks.listId, listId), isNull(tasks.deletedAt), isNull(tasks.parentId));
}

/** One task or subtask that is not in the trash. */
export async function findTask(db: Db, userId: string, id: string): Promise<Task | undefined> {
  const [row] = await db.select(taskFields).from(tasks).where(liveTask(userId, id));
  return row;
}

export async function findTaskDetail(db: Db, userId: string, id: string): Promise<TaskDetail | undefined> {
  const [row] = await db
    .select({ ...taskFields, notes: tasks.notes })
    .from(tasks)
    .where(liveTask(userId, id));
  return row;
}

/** Open and completed subtasks, in order. */
export async function findSubtasks(db: Db, userId: string, parentId: string): Promise<Task[]> {
  return db
    .select(taskFields)
    .from(tasks)
    .where(and(eq(tasks.userId, userId), eq(tasks.parentId, parentId), isNull(tasks.deletedAt)))
    .orderBy(asc(tasks.position), asc(tasks.id));
}

export async function findOpenTasks(
  db: Db,
  userId: string,
  listId: string,
  after: { position: string; id: string } | undefined,
  limit: number,
): Promise<Task[]> {
  const rest = after && sql`(${tasks.position}, ${tasks.id}) > (${after.position}, ${after.id})`;
  return db
    .select(taskFields)
    .from(tasks)
    .where(and(listTasks(userId, listId), isNull(tasks.completedAt), rest))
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
): Promise<Task[]> {
  // `completed_at` goes down and `id` goes up, so one row comparison cannot say this. The first condition is implied by
  // the second, and is there because Postgres can use it to start in the middle of the index.
  const rest =
    after &&
    and(
      lte(tasks.completedAt, after.completedAt),
      or(lt(tasks.completedAt, after.completedAt), gt(tasks.id, after.id)),
    );
  return db
    .select(taskFields)
    .from(tasks)
    .where(and(listTasks(userId, listId), isNotNull(tasks.completedAt), rest))
    .orderBy(desc(tasks.completedAt), asc(tasks.id))
    .limit(limit);
}

/** Returns nothing if the id is taken, by this user or another. */
export async function insertTask(
  tx: Db,
  userId: string,
  task: TaskGroup & { id: string; title: string; position: string },
): Promise<Task | undefined> {
  const [row] = await tx
    .insert(tasks)
    .values({ ...task, userId })
    .onConflictDoNothing({ target: tasks.id })
    .returning(taskFields);
  return row;
}

export async function updateTask(
  db: Db,
  userId: string,
  id: string,
  change: { title?: string; notes?: string; priority?: Priority } | { position: string },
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

/** Completes a task that is open. False if it already was completed, or is not there. */
export async function completeOpenTask(tx: Db, userId: string, id: string, completedAt: Date): Promise<boolean> {
  const rows = await tx
    .update(tasks)
    .set({ completedAt })
    .where(and(liveTask(userId, id), isNull(tasks.completedAt)))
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

/** True if the task is open now, also when it already was. */
export async function reopenTaskRow(db: Db, userId: string, id: string): Promise<boolean> {
  const rows = await db.update(tasks).set({ completedAt: null }).where(liveTask(userId, id)).returning({ id: tasks.id });
  return rows.length > 0;
}
