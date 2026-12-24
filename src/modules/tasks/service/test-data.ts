import { asc, eq } from "drizzle-orm";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { lists } from "@/modules/lists/db/schema";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { createTestDb } from "@/test/test-database";
import { tags } from "@/modules/tags/db/schema";
import { scheduleUndos, taskOccurrences, taskRepeats } from "../db/schedule-schema";
import { tasks, taskTags } from "../db/schema";
import { NO_DATES, type TaskDates } from "../domain/schedule";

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

export const repeatsOf = (userId: string) => db.select().from(taskRepeats).where(eq(taskRepeats.userId, userId));

export const occurrencesOf = (userId: string) =>
  db.select().from(taskOccurrences).where(eq(taskOccurrences.userId, userId)).orderBy(asc(taskOccurrences.originalDate));

type RepeatSeed = Partial<typeof taskRepeats.$inferInsert> & {
  dates?: Partial<TaskDates>;
  /** By original date: over, or the dates it was moved to. */
  touched?: Record<string, "skipped" | "completed" | Partial<TaskDates>>;
};

/**
 * A list with the task "R", which repeats every Monday from 1 March 2027, between two others. It has the subtasks "a",
 * ticked, and "b", and a tag. Unless something else is given, its current occurrence is the first, and its user is new.
 */
export async function seedRepeating({ userId: owner, dates = {}, touched = {}, ...repeat }: RepeatSeed = {}) {
  const userId = owner ?? (await newUser());
  const listId = await seedList(userId);
  const { R, Z } = await seedTasks(userId, listId, ["A", "R", "Z"]);
  const { a, b } = await seedTasks(userId, listId, ["a", "b"], { parentId: R });
  const tickedAt = new Date("2027-02-28T10:00:00Z");
  await db.update(tasks).set({ completedAt: tickedAt }).where(eq(tasks.id, a));
  const tagId = await seedTag(userId, "home", R, b);
  const row = {
    rule: "FREQ=WEEKLY;BYDAY=MO",
    startsOn: "2027-03-01",
    repeatsFrom: "2027-03-01",
    ...repeat,
    taskId: R,
    userId,
  };
  const current = Object.keys(dates).length > 0 ? dates : { dueDate: row.repeatsFrom };
  await db
    .update(tasks)
    .set({ ...current, notes: "Notes", priority: 2, occurrenceDate: row.repeatsFrom })
    .where(eq(tasks.id, R));
  await db.insert(taskRepeats).values(row);
  const occurrences = Object.entries(touched).map(([originalDate, what]) => ({
    userId,
    taskId: R,
    originalDate,
    ...(typeof what === "string" ? { state: what } : { ...NO_DATES, ...what, state: "moved" as const }),
  }));
  if (occurrences.length > 0) await db.insert(taskOccurrences).values(occurrences);
  return { userId, listId, tagId, tickedAt, id: R, other: Z, a, b };
}

/** Everything a user has in the tables of this module, except when rows were last written. */
export async function everythingOf(userId: string) {
  const [rows, tags, repeats, occurrences, undos] = await Promise.all([
    rowsOf(userId),
    taskTagsOf(userId),
    repeatsOf(userId),
    occurrencesOf(userId),
    undosOf(userId),
  ]);
  return { tasks: rows.map((row) => ({ ...row, updatedAt: null })), tags, repeats, occurrences, undos };
}

/** Every task row of a user, those in the trash too, in order of id. */
export const rowsOf = (userId: string) =>
  db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.id));

/** Every task title of a user in order of position, whatever list, parent or state the task has. */
export async function orderOf(userId: string): Promise<string> {
  const rows = await db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.position), asc(tasks.id));
  return rows.map((row) => row.title).join("");
}
