import { asc, eq } from "drizzle-orm";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { listColumns, lists } from "@/modules/lists/db/schema";
import { tasks } from "@/modules/tasks/db/schema";
import { expect } from "vitest";
import { db, newUser, seedTasks } from "@/modules/tasks/service/test-data";
import * as trash from "./trash";

/** What the integration tests of this module share. It writes straight to the tables, without the service under test. */

export async function seedNamedList(userId: string, name: string, position: string, isInbox = false): Promise<string> {
  const id = uuidv7();
  await db.insert(lists).values({ id, userId, name, position, isInbox });
  return id;
}

/** An Inbox with task I, and a list "Work" with tasks A (with subtasks s and t), B (in a board column) and C. */
export async function seedWork() {
  const userId = await newUser();
  const inboxId = await seedNamedList(userId, "Inbox", "a0", true);
  const workId = await seedNamedList(userId, "Work", "a1");
  const columnId = uuidv7();
  await db.insert(listColumns).values({ id: columnId, userId, listId: workId, name: "Doing", position: "a0" });
  const { I } = await seedTasks(userId, inboxId, ["I"]);
  const own = await seedTasks(userId, workId, ["A", "B", "C"]);
  await db.update(tasks).set({ columnId }).where(eq(tasks.id, own.B));
  const subs = await seedTasks(userId, workId, ["s", "t"], { parentId: own.A });
  return { userId, inboxId, workId, columnId, ids: { I, ...own, ...subs } };
}

export type Work = Awaited<ReturnType<typeof seedWork>>;

export const listRowsOf = (userId: string) =>
  db.select().from(lists).where(eq(lists.userId, userId)).orderBy(asc(lists.id));

/**
 * Every list with its tasks in order, as text: `Inbox: I | Work: A(s t) B C`. A `-` in front means "in the trash".
 * Subtasks are in brackets behind their task.
 */
export async function pictureOf(userId: string): Promise<string> {
  const [listRows, taskRows] = await Promise.all([
    db.select().from(lists).where(eq(lists.userId, userId)).orderBy(asc(lists.position)),
    db.select().from(tasks).where(eq(tasks.userId, userId)).orderBy(asc(tasks.position), asc(tasks.id)),
  ]);
  const mark = (row: { deletedAt: Date | null }) => (row.deletedAt ? "-" : "");
  const show = (row: (typeof taskRows)[number]): string => {
    const subs = taskRows.filter((sub) => sub.parentId === row.id && sub.listId === row.listId).map(show);
    return `${mark(row)}${row.title}${subs.length > 0 ? `(${subs.join(" ")})` : ""}`;
  };
  return listRows
    .map((list) => {
      const own = taskRows.filter((row) => row.listId === list.id && row.parentId === null).map(show);
      return `${mark(list)}${list.name}: ${own.join(" ")}`.trim();
    })
    .join(" | ");
}

export type Name = keyof Work["ids"] | "Work";
export type Step = ["delete" | "restore" | "delete for good", Name];

export async function run(work: Work, [what, name]: Step) {
  const isList = name === "Work";
  const id = isList ? work.workId : work.ids[name];
  const change = {
    delete: isList ? trash.deleteList : trash.deleteTask,
    restore: isList ? trash.restoreList : trash.restoreTask,
    "delete for good": isList ? trash.deleteListForGood : trash.deleteTaskForGood,
  }[what];
  return change(work.userId, { id });
}

export async function runAll(work: Work, steps: Step[]) {
  for (const step of steps) expect(await run(work, step), step.join(" ")).toMatchObject({ ok: true });
}

export const START = "Inbox: I | Work: A(s t) B C";
