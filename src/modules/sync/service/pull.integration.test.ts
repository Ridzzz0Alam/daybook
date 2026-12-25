import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { tasks } from "@/modules/tasks/db/schema";
import { db, deleteUsers, newUser, seedList, seedTag, seedTasks } from "@/modules/tasks/service/test-data";
import { deleteTaskForGood } from "@/modules/trash/service/trash";
import { type Copy, copyOf, deviceOf, due, place, pullAll, takeOver } from "@/test/sync-device";
import { describeIsolation } from "@/test/tenancy";
import * as pullService from "./pull";
import * as pushService from "./push";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
vi.mocked(getDb).mockReturnValue(db);

afterAll(deleteUsers);

let userId: string;
beforeEach(async () => {
  userId = await newUser();
});

const pull = (since: string | null, forUser: string | null = userId) => pullService.pullChanges(userId, { since, forUser });

describe("pullChanges", () => {
  it("gives a new user their Inbox, and then nothing", async () => {
    const { rows, cursor } = await pullAll(userId);
    expect(rows).toMatchObject([{ entity: "list", fields: { isInbox: true, name: "Inbox" }, clocks: {} }]);
    expect(await pullAll(userId, cursor)).toEqual({ rows: [], cursor });
  });

  it("gives what was there before sync, with tags and oldest clocks", async () => {
    const listId = await seedList(userId);
    const { A } = await seedTasks(userId, listId, ["A"]);
    const tagId = await seedTag(userId, "home", A);
    const copy = await copyOf(userId);
    expect(copy.get(`task ${A}`)).toMatchObject({ fields: { title: "A", listId, tags: { [tagId]: true }, trashed: false }, clocks: {} });
    expect(copy.get(`tag ${tagId}`)?.fields).toEqual({ name: "home" });
  });

  it("gives only what changed since, once, and says what is gone", async () => {
    const { A, B } = await seedTasks(userId, await seedList(userId), ["A", "B"]);
    const { cursor } = await pullAll(userId);
    const a = deviceOf(userId, "a");
    await a.push(a.set(1, "task", A, { title: "A1" }), a.set(2, "task", A, { title: "A2" }), a.set(2, "task", B, { trashed: true }));
    await deleteTaskForGood(userId, { id: B });
    const { rows } = await pullAll(userId, cursor);
    expect(rows).toHaveLength(2);
    expect(rows).toMatchObject([{ id: A, fields: { title: "A2" }, clocks: { title: a.clock(2) } }, { entity: "task", id: B, gone: true }]);
  });

  it("goes on in the middle of a transaction, and misses nothing that changes between two pages", async () => {
    const listId = await seedList(userId);
    const titles = Array.from({ length: 1200 }, (_, index) => `T${index}`);
    await db.insert(tasks).values(titles.map((title) => ({ id: uuidv7(), userId, listId, title, position: "a0" })));
    const copy: Copy = new Map();
    const first = await pull(null);
    if (!first.ok) throw new Error("expected a page");
    expect(first).toMatchObject({ hasMore: true });
    expect(first.rows).toHaveLength(500);
    takeOver(copy, first.rows);
    await db.update(tasks).set({ priority: 1 }).where(eq(tasks.userId, userId));
    takeOver(copy, (await pullAll(userId, first.cursor)).rows);
    const all = [...copy.values()].filter((row) => row.fields.listId === listId);
    expect(all).toHaveLength(1200);
    expect(all.every((row) => row.fields.priority === 1)).toBe(true);
  });

  it("keeps a page below what the host can send", async () => {
    const listId = await seedList(userId);
    const notes = "ő".repeat(20_000);
    const rows = Array.from({ length: 120 }, (_, index) => ({ id: uuidv7(), userId, listId, title: `T${index}`, notes, position: "a0" }));
    await db.insert(tasks).values(rows);
    const first = await pull(null);
    if (!first.ok) throw new Error("expected a page");
    expect(Buffer.byteLength(JSON.stringify(first))).toBeLessThan(2_100_000);
    expect(first.hasMore).toBe(true);
    expect((await copyOf(userId)).size).toBe(122);
  });

  it("makes a device start again if its cursor is not from here", async () => {
    const expired = { ok: false, error: "cursor_expired" };
    expect(await pull("nonsense")).toEqual(expired);
    expect(await pull(`1:999:task:${uuidv7()}`)).toEqual(expired);
    expect(await pull(`1:0:task:${"-".repeat(36)}`)).toEqual(expired);
  });
});

describe("a device that somebody else used before", () => {
  it("gets nothing and can send nothing", async () => {
    const other = { ok: false, error: "other_user" };
    expect(await pull(null, uuidv7())).toEqual(other);
    expect(await pull(null, null)).toEqual(other);
    expect(await pushService.pushChanges(userId, { userId: uuidv7(), deviceId: "a", changes: [] })).toEqual(other);
  });
});

/** Everything the owner has: a folder, list, column, tag, note version, and a repeating task with a subtask. */
async function seedAll(ownerId: string) {
  const a = deviceOf(ownerId, "a");
  const ids = { folder: uuidv7(), list: uuidv7(), column: uuidv7(), tag: uuidv7(), task: uuidv7(), sub: uuidv7() };
  const name = `Secret ${ids.task}`;
  const results = await a.push(
    a.set(0, "folder", ids.folder, { name, position: "a0" }),
    a.set(0, "list", ids.list, { name, folderId: ids.folder, position: "a0" }),
    a.set(0, "column", ids.column, { name, listId: ids.list, position: "a0" }),
    a.set(0, "tag", ids.tag, { name }),
    a.set(0, "task", ids.task, {
      title: name,
      ...place(ids.list, "a0", null, ids.column),
      ...due("2027-03-01", "FREQ=DAILY"),
      tags: { [ids.tag]: true },
    }),
    a.set(0, "task", ids.sub, { title: name, ...place(ids.list, "a0", ids.task) }),
    a.set(1, "task", ids.task, { notes: "One" }),
    deviceOf(ownerId, "a").set(2, "task", ids.task, { trashed: false }),
  );
  if (results.some((result) => result !== "done")) throw new Error("The owner's data was refused");
  await deviceOf(ownerId, "b").push(deviceOf(ownerId, "b").set(1, "task", ids.task, { notes: "Two" }));
  return { ids, name };
}

const snapshot = async (ownerId: string) => Object.fromEntries(await copyOf(ownerId));

let seeded: Awaited<ReturnType<typeof seedAll>>;
const seed = async (ownerId: string) => {
  seeded = await seedAll(ownerId);
  return { markers: [seeded.name, ...Object.values(seeded.ids)] };
};

describeIsolation(pullService, {
  pullChanges: { seed, snapshot, call: (fn, other) => fn(other, { since: null, forUser: other }) },
});

describeIsolation(pushService, {
  pushChanges: {
    seed,
    snapshot,
    async call(fn, other) {
      const { ids } = seeded;
      const b = deviceOf(other, "b");
      const own = uuidv7();
      const occurrence = { id: ids.task, occurrenceDate: "2027-03-01" };
      const changes = [
        b.set(30, "task", own, { title: "Mine", ...place(ids.list, "a0", null, ids.column), tags: { [ids.tag]: true } }),
        b.set(30, "list", uuidv7(), { name: "Mine", folderId: ids.folder, position: "a0" }),
        b.set(30, "folder", ids.folder, { name: "X", position: "a0" }),
        b.set(30, "list", ids.list, { name: "X", folderId: null, position: "a0" }),
        b.set(30, "list", ids.list, { trashed: true }),
        b.set(30, "column", ids.column, { name: "X", listId: ids.list, position: "a0" }),
        b.set(30, "tag", ids.tag, { name: "X" }),
        b.set(30, "task", ids.task, { title: "X", ...place(ids.list) }),
        b.set(30, "task", ids.task, { trashed: true }),
        b.set(30, "task", ids.sub, { completed: true }),
        b.set(30, "task", uuidv7(), { title: "X", ...place(ids.list, "a0", ids.task) }),
        b.act(30, "completeOccurrence", occurrence),
        b.act(30, "moveOccurrence", { ...occurrence, dueDate: "2027-03-02" }),
        b.act(30, "undo", { id: ids.task, changeId: uuidv7() }),
        b.act(30, "deleteFolder", { id: ids.folder }),
        b.act(30, "deleteColumn", { id: ids.column }),
        b.act(30, "deleteTag", { id: ids.tag }),
      ];
      const answer = await fn(other, { userId: other, deviceId: "b", changes });
      if (!answer.ok) throw new Error("expected results");
      // Only the first two are the other user's own, and those lost the owner's list, column, tag and folder.
      expect(answer.results.map((result) => result.status)).toEqual(["done", "done", ...changes.slice(2).map(() => "rejected")]);
      const mine = await copyOf(other);
      expect(mine.get(`task ${own}`)?.fields).toMatchObject({ columnId: null, tags: {} });
      return Object.fromEntries(mine);
    },
  },
});
