import { and, count, desc, eq, isNull, lt, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import type { ListedTask } from "../domain/tasks";
import { liveTask, selectListed } from "./queries";
import { tasks, taskTags } from "./schema";

/**
 * Finds a task outside the trash and locks its row until the transaction ends. Changes of its tags take this lock first, as sync does:
 * they also mark the task as changed (migration 0007), and in another order two of them could wait for each other.
 */
export async function holdLiveTask(tx: Db, userId: string, id: string): Promise<boolean> {
  const rows = await tx.select({ id: tasks.id }).from(tasks).where(liveTask(userId, id)).for("no key update");
  return rows.length > 0;
}

export async function insertTaskTag(tx: Db, userId: string, taskId: string, tagId: string): Promise<void> {
  await tx.insert(taskTags).values({ userId, taskId, tagId }).onConflictDoNothing();
}

export async function deleteTaskTag(db: Db, userId: string, taskId: string, tagId: string): Promise<void> {
  await db
    .delete(taskTags)
    .where(and(eq(taskTags.userId, userId), eq(taskTags.taskId, taskId), eq(taskTags.tagId, tagId)));
}

/**
 * How many tasks and subtasks `findTaggedTasks` finds in all. The ids go in an array, as in `findFirstOfColumns`: with a join,
 * Postgres reads the whole `tasks` table for a tag on many tasks.
 */
export async function countTagged(db: Db, userId: string, tagId: string): Promise<number> {
  const tagged = db
    .select({ id: taskTags.taskId })
    .from(taskTags)
    .where(and(eq(taskTags.userId, userId), eq(taskTags.tagId, tagId)));
  const [row] = await db
    .select({ count: count() })
    .from(tasks)
    .where(
      and(
        eq(tasks.userId, userId),
        isNull(tasks.deletedAt),
        isNull(tasks.repeatOf),
        sql`${tasks.id} = any(array(${tagged}))`,
      ),
    );
  return row?.count ?? 0;
}

/**
 * Tasks and subtasks with a tag, newest first, without the completed copies of a repeating task. A UUIDv7 starts with the
 * time it was made, so the order of the ids is that order, and the primary key of `task_tags` has it.
 */
export async function findTaggedTasks(
  db: Db,
  userId: string,
  tagId: string,
  after: { id: string } | undefined,
  limit: number,
): Promise<ListedTask[]> {
  return selectListed(db, userId)
    .innerJoin(taskTags, and(eq(taskTags.taskId, tasks.id), eq(taskTags.userId, userId)))
    .where(
      and(
        eq(taskTags.tagId, tagId),
        eq(tasks.userId, userId),
        isNull(tasks.deletedAt),
        isNull(tasks.repeatOf),
        after && lt(taskTags.taskId, after.id),
      ),
    )
    .orderBy(desc(taskTags.taskId))
    .limit(limit);
}
