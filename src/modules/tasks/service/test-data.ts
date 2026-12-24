import { asc, eq } from "drizzle-orm";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { lists } from "@/modules/lists/db/schema";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { createTestDb } from "@/test/test-database";
import { tags } from "@/modules/tags/db/schema";
import { scheduleUndos } from "../db/schedule-schema";
import { tasks, taskTags } from "../db/schema";

/** What the integration tests of this module share. It writes straight to the tables, without the service under test. */
export const db = createTestDb();

export const missing = { ok: false, error: "not_found" };
export const invalid = (...fields: string[]) => ({ ok: false, error: "invalid", fields });

const userIds: string[] = [];

export async function newUser(): Promise<string> {
  const [user] = await createTestUsers(1);
  if (!user) throw new Error("expected a user");
  userIds.push(user.id);
  return user.id;
}

export const deleteUsers = () => deleteTestUsers(userIds);

export async function seedList(userId: string, position = "a0"): Promise<string> {
  const id = uuidv7();
  await db.insert(lists).values({ id, userId, name: "List", position });
  return id;
}

type Extra = Partial<typeof tasks.$inferInsert>;

/** Writes tasks in this order, and returns their ids by title. */
export async function seedTasks<Title extends string>(
  userId: string,
  listId: string,
  titles: Title[],
  extra: Extra = {},
): Promise<Record<Title, string>> {
  const rows = titles.map((title, index) => ({ id: uuidv7(), userId, listId, title, position: `a${index}`, ...extra }));
  await db.insert(tasks).values(rows);
  return Object.fromEntries(rows.map((row) => [row.title, row.id])) as Record<Title, string>;
}

/** Writes a tag, on these tasks, and returns its id. */
export async function seedTag(userId: string, name: string, ...taskIds: string[]): Promise<string> {
  const tagId = uuidv7();
  await db.insert(tags).values({ id: tagId, userId, name });
  if (taskIds.length > 0) await db.insert(taskTags).values(taskIds.map((taskId) => ({ userId, tagId, taskId })));
  return tagId;
}

export const taskTagsOf = (userId: string) =>
  db.select().from(taskTags).where(eq(taskTags.userId, userId)).orderBy(asc(taskTags.taskId), asc(taskTags.tagId));

export const undosOf = (userId: string) => db.select().from(scheduleUndos).where(eq(scheduleUndos.userId, userId));

/** Every task row of a user, those in the trash too, in order of id. */
export const rowsOf = (userId: string) =>
  db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.id));

/** Every task title of a user in order of position, whatever list, parent or state the task has. */
export async function orderOf(userId: string): Promise<string> {
  const rows = await db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.position), asc(tasks.id));
  return rows.map((row) => row.title).join("");
}
