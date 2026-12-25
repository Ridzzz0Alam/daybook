import { and, eq, inArray } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { users } from "@/modules/auth/db/schema";
import { listColumns, lists } from "@/modules/lists/db/schema";
import { userSettings } from "@/modules/settings/db/schema";
import { DEFAULT_TIME_ZONE } from "@/modules/settings/domain/settings";
import { tags } from "@/modules/tags/db/schema";
import { taskOccurrences, taskRepeats } from "@/modules/tasks/db/schedule-schema";
import { tasks, taskTags } from "@/modules/tasks/db/schema";
import { LISTS, makeUserRows, TAGS } from "./rows";

/** What scripts/seed-tasks.mts saves: the numbers of the spec. */
export const TASKS_PER_USER = 10_000;
/** Only that script uses these addresses, so they say which users are its own. The first one is measured. */
export const SEED_EMAILS = ["speed-seed-1@example.test", "speed-seed-2@example.test"] as const;

const BATCH = 1000;

/** Saves a user for each address, each with `count` tasks. The caller runs this in a transaction. */
export async function writeUsers(tx: Db, emails: readonly string[], count: number): Promise<void> {
  const saved = emails.map((email) => ({ id: uuidv7(), name: "Speed test", email, emailVerified: true }));
  await tx.insert(users).values(saved);
  await tx.insert(userSettings).values(saved.map(({ id }) => ({ userId: id, timeZone: DEFAULT_TIME_ZONE, weekStart: 1 as const })));
  const all = saved.map(({ id }) => makeUserRows(id, count));
  await tx.insert(lists).values(all.flatMap((rows) => rows.lists));
  await tx.insert(listColumns).values(all.flatMap((rows) => rows.columns));
  await tx.insert(tags).values(all.flatMap((rows) => rows.tags));
  // In turns, so that the rows of the users are mixed in the table, as in real use.
  for (let from = 0; from < count; from += BATCH) {
    for (const rows of all) await tx.insert(tasks).values(rows.tasks.slice(from, from + BATCH));
  }
  await tx.insert(taskRepeats).values(all.flatMap((rows) => rows.repeats));
  await tx.insert(taskOccurrences).values(all.flatMap((rows) => rows.occurrences));
  const tagged = all.flatMap((rows) => rows.taskTags);
  for (let from = 0; from < tagged.length; from += BATCH) {
    await tx.insert(taskTags).values(tagged.slice(from, from + BATCH));
  }
}

/** Deletes the users with exactly these addresses, and everything they own (on delete cascade). */
export async function deleteUsers(db: Db, emails: readonly string[]): Promise<number> {
  const rows = await db.delete(users).where(inArray(users.email, [...emails])).returning({ id: users.id });
  return rows.length;
}

/** The ids that the page queries need. */
export type SpeedUser = { userId: string; bigList: string; doneList: string; bigTag: string; smallTag: string };

export async function findSpeedUser(db: Db, email: string | undefined): Promise<SpeedUser | undefined> {
  if (!email) return undefined;
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (!user) return undefined;
  const listOf = async (name: string) => {
    const [row] = await db.select({ id: lists.id }).from(lists).where(and(eq(lists.userId, user.id), eq(lists.name, name)));
    if (!row) throw new Error(`The speed user has no list "${name}"`);
    return row.id;
  };
  const tagOf = async (name: string) => {
    const [row] = await db.select({ id: tags.id }).from(tags).where(and(eq(tags.userId, user.id), eq(tags.name, name)));
    if (!row) throw new Error(`The speed user has no tag "${name}"`);
    return row.id;
  };
  return {
    userId: user.id,
    bigList: await listOf(LISTS.big),
    doneList: await listOf(LISTS.done),
    bigTag: await tagOf(TAGS.big),
    smallTag: await tagOf(TAGS.small),
  };
}
