import { and, eq, isNull } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { folders, listColumns, lists } from "@/modules/lists/db/schema";
import { tags } from "@/modules/tags/db/schema";
import { taskOccurrences, taskRepeats } from "@/modules/tasks/db/schedule-schema";
import { tasks, taskTags } from "@/modules/tasks/db/schema";
import { db, deleteUsers, newUser, seedList, seedRepeating, seedTasks } from "@/modules/tasks/service/test-data";
import { deleteTestUsers } from "@/test/auth";
import { noteVersions, syncChanges, syncCounters } from "./schema";

afterAll(deleteUsers);

let userId: string;
beforeEach(async () => {
  userId = await newUser();
});

const changesOf = (user: string) => db.select().from(syncChanges).where(eq(syncChanges.userId, user));

async function lastOf(user: string): Promise<number> {
  const [row] = await db.select().from(syncCounters).where(eq(syncCounters.userId, user));
  return row?.last ?? 0;
}

/** What `write` marked, as kind and id. All of it must have the next number. */
async function markedBy(write: () => Promise<unknown>): Promise<string[]> {
  const before = await lastOf(userId);
  await write();
  const marked = (await changesOf(userId)).filter((row) => row.seq === null || row.seq > before);
  expect(new Set(marked.map((row) => row.seq))).toEqual(new Set(marked.length > 0 ? [before + 1] : []));
  return marked.map((row) => `${row.entity} ${row.id}`).sort();
}

describe("what the triggers mark", () => {
  it("marks folders, lists, columns and tags that are added, changed or deleted", async () => {
    const [id, folderId, listId] = [uuidv7(), uuidv7(), await seedList(userId)];
    const row = { id, userId, name: "A" };
    await db.insert(folders).values({ ...row, id: folderId, position: "a0" });
    const cases = [
      ["folder", folders, { ...row, position: "a1" }],
      ["list", lists, { ...row, position: "a1", folderId }],
      ["column", listColumns, { ...row, position: "a1", listId }],
      ["tag", tags, row],
    ] as const;
    for (const [entity, table, values] of cases) {
      const own = and(eq(table.userId, userId), eq(table.id, id));
      const marked = [`${entity} ${id}`];
      expect(await markedBy(() => db.insert(table).values(values as never))).toEqual(marked);
      expect(await markedBy(() => db.update(table).set({ name: "B" }).where(own))).toEqual(marked);
      expect(await markedBy(() => db.delete(table).where(own))).toEqual(marked);
    }
  });

  it("marks a task for its row, tags, rule and occurrences", async () => {
    const { userId: owner, id, tagId } = await seedRepeating();
    userId = owner;
    const marked = [`task ${id}`];
    const ofTask = eq(taskOccurrences.taskId, id);
    const occurrence = { userId, taskId: id, originalDate: "2027-03-08", state: "skipped" as const };

    expect(await markedBy(() => db.update(tasks).set({ title: "B" }).where(eq(tasks.id, id)))).toEqual(marked);
    expect(await markedBy(() => db.delete(taskTags).where(eq(taskTags.taskId, id)))).toEqual(marked);
    expect(await markedBy(() => db.insert(taskTags).values({ userId, taskId: id, tagId }))).toEqual(marked);
    expect(await markedBy(() => db.insert(taskOccurrences).values(occurrence))).toEqual(marked);
    expect(await markedBy(() => db.update(taskOccurrences).set({ state: "completed" }).where(ofTask))).toEqual(marked);
    expect(await markedBy(() => db.delete(taskOccurrences).where(ofTask))).toEqual(marked);
    expect(await markedBy(() => db.update(taskRepeats).set({ rule: "FREQ=DAILY" }).where(eq(taskRepeats.taskId, id)))).toEqual(marked);
    expect(await markedBy(() => db.delete(taskRepeats).where(eq(taskRepeats.taskId, id)))).toEqual(marked);
  });

  it("marks a version of notes, and its task when that is deleted with it", async () => {
    const { A } = await seedTasks(userId, await seedList(userId), ["A"]);
    const id = uuidv7();
    const own = eq(noteVersions.id, id);
    expect(await markedBy(() => db.insert(noteVersions).values({ id, userId, taskId: A, text: "Old" }))).toEqual([`noteVersion ${id}`]);
    expect(await markedBy(() => db.update(noteVersions).set({ dismissed: true }).where(own))).toEqual([`noteVersion ${id}`]);
    expect(await markedBy(() => db.delete(tasks).where(eq(tasks.id, A)))).toEqual([`noteVersion ${id}`, `task ${A}`]);
  });

  it("marks every row of a statement once, and nothing if no row changed", async () => {
    const listId = await seedList(userId);
    const { A, B } = await seedTasks(userId, listId, ["A", "B"]);
    const twice = () =>
      db.transaction(async (tx) => {
        await tx.update(tasks).set({ title: "C" }).where(eq(tasks.listId, listId));
        await tx.update(tasks).set({ title: "D" }).where(eq(tasks.id, A));
      });
    expect(await markedBy(twice)).toEqual([`task ${A}`, `task ${B}`].sort());
    expect(await markedBy(() => db.update(tasks).set({ title: "E" }).where(eq(tasks.id, uuidv7())))).toEqual([]);
  });
});

describe("the numbers", () => {
  it("takes none for a change that is rolled back", async () => {
    await seedList(userId);
    const before = [await lastOf(userId), await changesOf(userId)];
    const failing = db.transaction(async (tx) => {
      await tx.insert(lists).values({ id: uuidv7(), userId, name: "A", position: "a1" });
      throw new Error("no");
    });
    await expect(failing).rejects.toThrow("no");
    expect([await lastOf(userId), await changesOf(userId)]).toEqual(before);
  });

  it("shows them in their order when transactions overlap: nothing below the last number can still appear", async () => {
    const add = () => db.insert(lists).values({ id: uuidv7(), userId, name: "A", position: "a1" });
    let seen: number[] = [];
    let late: number[] = [];
    let isDone = false;
    const watch = async () => {
      while (!isDone) {
        const now = (await changesOf(userId)).flatMap(({ seq }) => seq ?? []);
        const added = now.filter((seq) => !seen.includes(seq));
        late = [...late, ...added.filter((seq) => seq < Math.max(0, ...seen))];
        seen = now;
      }
    };
    const watching = watch();
    await Promise.all(Array.from({ length: 40 }, add));
    isDone = true;
    await watching;
    const all = (await changesOf(userId)).map((row) => row.seq);
    expect(all.sort((a, b) => Number(a) - Number(b))).toEqual(Array.from({ length: 40 }, (_, index) => index + 1));
    // A device that had pulled up to a higher number would never have seen these.
    expect(late).toEqual([]);
  });

  it("leaves nothing without a number", async () => {
    await seedTasks(userId, await seedList(userId), ["A", "B"]);
    const open = await db.select().from(syncChanges).where(and(eq(syncChanges.userId, userId), isNull(syncChanges.seq)));
    expect(open).toEqual([]);
  });
});

it("lets a user be deleted with everything", async () => {
  const { userId: owner } = await seedRepeating();
  await deleteTestUsers([owner]);
  expect(await changesOf(owner)).toEqual([]);
});
