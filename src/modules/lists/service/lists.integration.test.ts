import { setTimeout as sleep } from "node:timers/promises";
import { eq, sql } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { describeIsolation } from "@/test/tenancy";
import { createTestDb } from "@/test/test-database";
import { lockListOrder } from "../db/queries";
import { folders, lists } from "../db/schema";
import { createFolder } from "./folders";
import * as listsService from "./lists";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

const { createList, getListOverview, moveList, renameList, setListView } = listsService;
const db = createTestDb();
const userIds: string[] = [];

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(() => deleteTestUsers(userIds));

async function newUser(): Promise<string> {
  const [user] = await createTestUsers(1);
  if (!user) throw new Error("expected a user");
  userIds.push(user.id);
  return user.id;
}

async function newFolder(userId: string): Promise<string> {
  const id = uuidv7();
  expect(await createFolder(userId, { id, name: "Folder" })).toMatchObject({ ok: true });
  return id;
}

/** Writes lists straight to the table, in this order, and returns their ids by name. */
async function seedLists<Name extends string>(userId: string, ...names: Name[]): Promise<Record<Name, string>> {
  const rows = names.map((name, index) => ({ id: uuidv7(), userId, name, position: `a${index}` }));
  await db.insert(lists).values(rows);
  return Object.fromEntries(rows.map((row) => [row.name, row.id])) as Record<Name, string>;
}

const rowsOf = (userId: string) => db.select().from(lists).where(eq(lists.userId, userId)).orderBy(lists.id);
const namesOf = async (userId: string) => (await getListOverview(userId)).lists.map((list) => list.name);

describe("getListOverview", () => {
  it("gives a new user one Inbox, also when two tabs open at once", async () => {
    const userId = await newUser();

    const [first, second] = await Promise.all([getListOverview(userId), getListOverview(userId)]);

    expect(first).toEqual({
      inbox: { id: expect.any(String), name: "Inbox", folderId: null, isInbox: true, view: "list" },
      folders: [],
      lists: [],
      columns: [],
    });
    expect(second).toEqual(first);
    expect(await rowsOf(userId)).toHaveLength(1);
  });

  it("leaves out lists in the trash", async () => {
    const userId = await newUser();
    const ids = await seedLists(userId, "Kept", "Gone");
    await db.update(lists).set({ deletedAt: new Date(), deletionId: ids.Gone }).where(eq(lists.id, ids.Gone));

    expect(await namesOf(userId)).toEqual(["Kept"]);
  });
});

describe("createList", () => {
  it("adds lists at the end, trimmed, in a folder or in none", async () => {
    const userId = await newUser();
    const folderId = await newFolder(userId);
    const [first, second] = [uuidv7(), uuidv7()];

    const result = await createList(userId, { id: first, name: "  Home ", folderId: null });
    await createList(userId, { id: second, name: "Work", folderId });

    const home = { id: first, name: "Home", folderId: null, isInbox: false, view: "list" };
    expect(result).toEqual({ ok: true, list: home });
    expect((await getListOverview(userId)).lists).toEqual([home, { ...home, id: second, name: "Work", folderId }]);
  });

  it("adds one list when the same request arrives twice", async () => {
    const userId = await newUser();
    const input = { id: uuidv7(), name: "Home", folderId: null };

    const results = await Promise.all([createList(userId, input), createList(userId, input)]);

    expect(results[0]).toMatchObject({ ok: true, list: { id: input.id } });
    expect(results[1]).toEqual(results[0]);
    expect(await rowsOf(userId)).toHaveLength(1);
  });

  it("gives lists created at once different places", async () => {
    const userId = await newUser();

    await Promise.all(["A", "B", "C"].map((name) => createList(userId, { id: uuidv7(), name, folderId: null })));

    expect(new Set((await rowsOf(userId)).map((row) => row.position)).size).toBe(3);
  });

  it("rejects invalid input and stores nothing", async () => {
    const userId = await newUser();
    const valid = { id: uuidv7(), name: "Home", folderId: null };

    expect(await createList(userId, { ...valid, name: " " })).toEqual({ ok: false, error: "invalid", fields: ["name"] });
    expect(await createList(userId, { ...valid, id: "1" })).toEqual({ ok: false, error: "invalid", fields: ["id"] });
    expect(await createList(userId, null)).toEqual({ ok: false, error: "invalid", fields: ["input"] });
    expect(await rowsOf(userId)).toEqual([]);
  });

  it("answers another user's folder or list id like one that does not exist", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);
    const theirFolder = await newFolder(otherId);
    const { Theirs } = await seedLists(otherId, "Theirs");
    const valid = { id: uuidv7(), name: "Home", folderId: null };
    const missing = { ok: false, error: "not_found" };

    expect(await createList(userId, { ...valid, folderId: theirFolder })).toEqual(missing);
    expect(await createList(userId, { ...valid, folderId: uuidv7() })).toEqual(missing);
    expect(await createList(userId, { ...valid, id: Theirs })).toEqual(missing);
    expect(await rowsOf(userId)).toEqual([]);
  });
});

describe("renameList", () => {
  it("saves the trimmed name, and refuses an invalid one", async () => {
    const userId = await newUser();
    const { Home } = await seedLists(userId, "Home");

    expect(await renameList(userId, { id: Home, name: " House " })).toEqual({ ok: true });
    expect(await renameList(userId, { id: Home, name: "x".repeat(101) })).toEqual({
      ok: false,
      error: "invalid",
      fields: ["name"],
    });
    expect(await namesOf(userId)).toEqual(["House"]);
  });
});

describe("moveList", () => {
  it.each([
    ["after another", "A", "after", "B", "BACD"],
    ["after the last", "A", "after", "D", "BCDA"],
    ["before another", "D", "before", "B", "ADBC"],
    ["before the first", "C", "before", "A", "CABD"],
    ["to the start", "C", "start", undefined, "CABD"],
    ["to the end", "B", "end", undefined, "ACDB"],
    ["to where it already is", "B", "after", "A", "ABCD"],
  ] as const)("moves a list %s", async (_what, moving, place, neighbour, expected) => {
    const userId = await newUser();
    const ids = await seedLists(userId, "A", "B", "C", "D");
    const target = neighbour ? { place, id: ids[neighbour] } : { place };

    expect(await moveList(userId, { id: ids[moving], folderId: null, target })).toEqual({ ok: true });

    expect((await namesOf(userId)).join("")).toBe(expected);
  });

  it("writes only the row that moves", async () => {
    const userId = await newUser();
    const ids = await seedLists(userId, "A", "B", "C");
    const before = await rowsOf(userId);

    await moveList(userId, { id: ids.C, folderId: null, target: { place: "before", id: ids.A } });

    const after = await rowsOf(userId);
    expect(after.filter((row, index) => row.position !== before[index]?.position).map((row) => row.name)).toEqual(["C"]);
    expect(after.filter((row) => row.name !== "C")).toEqual(before.filter((row) => row.name !== "C"));
  });

  it("moves a list into a folder and out again", async () => {
    const userId = await newUser();
    const folderId = await newFolder(userId);
    const { Home } = await seedLists(userId, "Home");
    const folderOf = async () => (await getListOverview(userId)).lists[0]?.folderId;

    await moveList(userId, { id: Home, folderId, target: { place: "end" } });
    expect(await folderOf()).toBe(folderId);

    await moveList(userId, { id: Home, folderId: null, target: { place: "end" } });
    expect(await folderOf()).toBeNull();
  });

  it("keeps two lists moved to the same place at once, in different places", async () => {
    const userId = await newUser();
    const ids = await seedLists(userId, "A", "B", "C", "D");
    const target = { place: "after", id: ids.A };

    const results = await Promise.all(
      [ids.C, ids.D].map((id) => moveList(userId, { id, folderId: null, target })),
    );

    expect(results).toEqual([{ ok: true }, { ok: true }]);
    expect(["ACDB", "ADCB"]).toContain((await namesOf(userId)).join(""));
    expect(new Set((await rowsOf(userId)).map((row) => row.position)).size).toBe(4);
  });

  it("waits for another change to the order, and then sees it", async () => {
    const userId = await newUser();
    const ids = await seedLists(userId, "A", "B", "C", "D");
    let move: Promise<unknown> | undefined;

    await db.transaction(async (tx) => {
      await lockListOrder(tx, userId);
      move = moveList(userId, { id: ids.C, folderId: null, target: { place: "after", id: ids.A } });
      // Long enough for the move to finish if it did not wait. It would then have taken this same key.
      await sleep(500);
      await tx.update(lists).set({ position: generateKeyBetween("a0", "a1") }).where(eq(lists.id, ids.D));
    });

    expect(await move).toEqual({ ok: true });
    expect((await namesOf(userId)).join("")).toBe("ACDB");
    expect(new Set((await rowsOf(userId)).map((row) => row.position)).size).toBe(4);
  });

  it("does not reuse the place of a list in the trash", async () => {
    const userId = await newUser();
    const ids = await seedLists(userId, "A", "B", "C");
    await db.update(lists).set({ deletedAt: new Date(), deletionId: ids.B }).where(eq(lists.id, ids.B));

    await moveList(userId, { id: ids.C, folderId: null, target: { place: "after", id: ids.A } });

    const { rows } = await db.execute(sql`select name from lists where user_id = ${userId} order by position`);
    expect(rows.map((row) => row.name)).toEqual(["A", "C", "B"]);
  });

  it("refuses a target, folder or list that is not there, and changes nothing", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);
    const ids = await seedLists(userId, "A", "B");
    const { Theirs } = await seedLists(otherId, "Theirs");
    const theirFolder = await newFolder(otherId);
    const before = await rowsOf(userId);
    const valid = { id: ids.A, folderId: null, target: { place: "after", id: ids.B } };
    const missing = { ok: false, error: "not_found" };

    expect(await moveList(userId, { ...valid, target: { place: "after", id: Theirs } })).toEqual(missing);
    expect(await moveList(userId, { ...valid, target: { place: "before", id: uuidv7() } })).toEqual(missing);
    expect(await moveList(userId, { ...valid, target: { place: "after", id: ids.A } })).toEqual(missing);
    expect(await moveList(userId, { ...valid, folderId: theirFolder })).toEqual(missing);
    expect(await moveList(userId, { ...valid, id: Theirs })).toEqual(missing);
    expect(await moveList(userId, { ...valid, target: { place: "top" } })).toEqual({
      ok: false,
      error: "invalid",
      fields: ["target"],
    });
    expect(await rowsOf(userId)).toEqual(before);
  });
});

it("setListView remembers the view of a list and of the Inbox, and refuses others", async () => {
  const [userId, otherId] = await Promise.all([newUser(), newUser()]);
  const { inbox } = await getListOverview(userId);
  const { Home, Gone } = await seedLists(userId, "Home", "Gone");
  const { Theirs } = await seedLists(otherId, "Theirs");
  await db.update(lists).set({ deletedAt: new Date(), deletionId: Gone }).where(eq(lists.id, Gone));

  for (const id of [inbox.id, Home]) expect(await setListView(userId, { id, view: "board" })).toEqual({ ok: true });
  for (const id of [Gone, Theirs, uuidv7()]) {
    expect(await setListView(userId, { id, view: "board" })).toEqual({ ok: false, error: "not_found" });
  }
  expect(await setListView(userId, { id: Home, view: "table" })).toMatchObject({ error: "invalid", fields: ["view"] });
  expect(await getListOverview(userId)).toMatchObject({ inbox: { view: "board" }, lists: [{ id: Home, view: "board" }] });
  expect((await rowsOf(otherId)).map((row) => row.view)).toEqual(["list"]);
});

describe("the Inbox", () => {
  it("cannot be renamed, moved, put in a folder or used as a neighbour", async () => {
    const userId = await newUser();
    const folderId = await newFolder(userId);
    const { inbox } = await getListOverview(userId);
    const { Home } = await seedLists(userId, "Home");
    const before = await rowsOf(userId);
    const missing = { ok: false, error: "not_found" };

    expect(await renameList(userId, { id: inbox.id, name: "Mine" })).toEqual(missing);
    expect(await moveList(userId, { id: inbox.id, folderId, target: { place: "end" } })).toEqual(missing);
    expect(
      await moveList(userId, { id: Home, folderId: null, target: { place: "before", id: inbox.id } }),
    ).toEqual(missing);
    expect(await rowsOf(userId)).toEqual(before);
  });
});

/** A case whose owner has one list in one folder; `call` aims at both. */
function listCase<Fn>(call: (fn: Fn, otherUserId: string, ids: { listId: string; folderId: string }) => Promise<unknown>) {
  const ids = { listId: uuidv7(), folderId: uuidv7() };
  return {
    seed: async (userId: string) => {
      await db.insert(folders).values({ id: ids.folderId, userId, name: `Folder ${ids.folderId}`, position: "a0" });
      await db.insert(lists).values({ id: ids.listId, userId, folderId: ids.folderId, name: "Secret", position: "a0" });
      return { markers: [ids.listId, ids.folderId, "Secret"] };
    },
    call: (fn: Fn, otherUserId: string) => call(fn, otherUserId, ids),
    snapshot: rowsOf,
  };
}

describeIsolation(listsService, {
  getListOverview: listCase((fn, userId) => fn(userId)),
  createList: listCase((fn, userId, { listId }) => fn(userId, { id: listId, name: "Mine", folderId: null })),
  renameList: listCase((fn, userId, { listId }) => fn(userId, { id: listId, name: "Mine" })),
  setListView: listCase((fn, userId, { listId }) => fn(userId, { id: listId, view: "board" })),
  moveList: listCase((fn, userId, { listId }) => fn(userId, { id: listId, folderId: null, target: { place: "end" } })),
});
