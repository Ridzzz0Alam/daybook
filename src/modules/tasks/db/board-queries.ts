import { and, asc, count, eq, isNull, lte, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import type { ListedTask } from "../domain/tasks";
import { listTasks, selectListed } from "./queries";
import { tasks } from "./schema";

function openTasksOf(userId: string, listId: string) {
  return and(listTasks(userId, listId), isNull(tasks.completedAt));
}

/**
 * The first `limit` open tasks of every column at once, in the list's order. It reads the list's open tasks one time,
 * where a query for each column would do that again and again. The ids go in an array: with a join, Postgres expects one row
 * and compares every task with every other, which takes over a second with 5,000 tasks.
 */
export async function findFirstOfColumns(
  db: Db,
  userId: string,
  listId: string,
  limit: number,
): Promise<ListedTask[]> {
  const ranked = db
    .select({
      id: tasks.id,
      place: sql<number>`row_number() over (partition by ${tasks.columnId} order by ${tasks.position}, ${tasks.id})`.as("place"),
    })
    .from(tasks)
    .where(openTasksOf(userId, listId))
    .as("ranked");
  const firstIds = db.select({ id: ranked.id }).from(ranked).where(lte(ranked.place, limit));
  return selectListed(db, userId)
    .where(and(openTasksOf(userId, listId), sql`${tasks.id} = any(array(${firstIds}))`))
    .orderBy(asc(tasks.position), asc(tasks.id));
}

/** Open tasks of each column, `null` for those in none. A column without any is left out. */
export async function countOpenByColumn(db: Db, userId: string, listId: string) {
  return db
    .select({ columnId: tasks.columnId, count: count() })
    .from(tasks)
    .where(openTasksOf(userId, listId))
    .groupBy(tasks.columnId);
}

/** Completed tasks and those in the trash too: any that is left keeps the column from being deleted. */
export async function clearColumn(tx: Db, userId: string, listId: string, columnId: string): Promise<void> {
  await tx
    .update(tasks)
    .set({ columnId: null })
    .where(and(eq(tasks.userId, userId), eq(tasks.listId, listId), eq(tasks.columnId, columnId)));
}
