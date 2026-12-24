import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Db } from "@/lib/db/client";
import type { ListedTask } from "../domain/tasks";
import { selectListed } from "./queries";
import { tasks } from "./schema";

const isFoundBy = (tsQuery: string) =>
  sql<boolean>`${tasks.search} @@ to_tsquery('public.daybook'::regconfig, ${tsQuery})`;

/**
 * Tasks and subtasks outside the trash, without the completed copies of a repeating task: those that match `inTitle`
 * first, and then the newest first. A UUIDv7 starts with the time it was made, so the order of the ids is that order.
 */
export async function findMatches(
  db: Db,
  userId: string,
  query: { anywhere: string; inTitle: string },
  after: { inTitle: boolean; id: string } | undefined,
  limit: number,
): Promise<{ id: string; inTitle: boolean; parentTitle: string | null }[]> {
  const parents = alias(tasks, "parents");
  const inTitle = isFoundBy(query.inTitle);
  return db
    .select({ id: tasks.id, inTitle, parentTitle: parents.title })
    .from(tasks)
    .leftJoin(parents, and(eq(parents.id, tasks.parentId), eq(parents.userId, userId), isNull(parents.deletedAt)))
    .where(
      and(
        eq(tasks.userId, userId),
        isNull(tasks.deletedAt),
        isNull(tasks.repeatOf),
        isFoundBy(query.anywhere),
        after && sql`(${inTitle}, ${tasks.id}) < (${after.inTitle}, ${after.id})`,
      ),
    )
    .orderBy(desc(inTitle), desc(tasks.id))
    .limit(limit);
}

/** In no order. */
export async function findListedTasks(db: Db, userId: string, ids: string[]): Promise<ListedTask[]> {
  return selectListed(db, userId).where(
    and(eq(tasks.userId, userId), inArray(tasks.id, ids), isNull(tasks.deletedAt)),
  );
}
