import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { describeIsolation } from "@/test/tenancy";
import { createTestDb } from "@/test/test-database";
import { listColumns, lists } from "../db/schema";
import * as inTransaction from "./in-transaction";

const { hasList, lockLists } = inTransaction;
const db = createTestDb();
const userIds: string[] = [];

afterAll(() => deleteTestUsers(userIds));

const rowsOf = (userId: string) => db.select().from(lists).where(eq(lists.userId, userId)).orderBy(lists.id);

describe("hasList and lockLists", () => {
  it("know the user's lists and Inbox, and not those in the trash or unknown", async () => {
    const [user] = await createTestUsers(1);
    if (!user) throw new Error("expected a user");
    userIds.push(user.id);
    const [inbox, home, gone] = [uuidv7(), uuidv7(), uuidv7()];
    await db.insert(lists).values([
      { id: inbox, userId: user.id, name: "Inbox", position: "a0", isInbox: true },
      { id: home, userId: user.id, name: "Home", position: "a1" },
      { id: gone, userId: user.id, name: "Gone", position: "a2", deletedAt: new Date(), deletionId: gone },
    ]);
    const lock = (...ids: string[]) => db.transaction((tx) => lockLists(tx, user.id, ids));

    expect(await Promise.all([inbox, home, gone, uuidv7()].map((id) => hasList(db, user.id, id)))).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(await lock(home, inbox, home)).toBe(true);
    expect(await lock(home, gone)).toBe(false);
    expect(await lock(home, uuidv7())).toBe(false);
  });
});

/** The answer is only true or false, so this also fails if it is true for the owner's list. */
function listCase<Fn>(call: (fn: Fn, otherUserId: string, listId: string) => Promise<boolean>) {
  const listId = uuidv7();
  return {
    seed: async (userId: string) => {
      await db.insert(lists).values({ id: listId, userId, name: "Secret", position: "a0" });
      return { markers: [listId] };
    },
    call: async (fn: Fn, otherUserId: string) => {
      expect(await call(fn, otherUserId, listId)).toBe(false);
    },
    snapshot: rowsOf,
  };
}

/** The owner has one list, in the trash or not. What the call answers and changes is checked by `describeIsolation`. */
function trashCase<Fn>(isDeleted: boolean, call: (fn: Fn, tx: Db, otherUserId: string, listId: string) => Promise<unknown>) {
  const id = uuidv7();
  const name = `Secret ${id}`;
  return {
    seed: async (userId: string) => {
      const deletion = isDeleted ? { deletedAt: new Date(), deletionId: id } : {};
      await db.insert(lists).values({ id, userId, name, position: "a0", ...deletion });
      return { markers: [id, name] };
    },
    call: (fn: Fn, otherUserId: string) => db.transaction((tx) => call(fn, tx, otherUserId, id)),
    snapshot: rowsOf,
  };
}

/** The owner has one list with one column. */
function columnCase<Fn>(call: (fn: Fn, tx: Db, otherUserId: string, ids: { listId: string; id: string }) => Promise<unknown>) {
  const ids = { listId: uuidv7(), id: uuidv7() };
  return {
    seed: async (userId: string) => {
      await db.insert(lists).values({ id: ids.listId, userId, name: "List", position: "a0" });
      await db.insert(listColumns).values({ ...ids, userId, name: "Secret", position: "a0" });
      return { markers: [ids.listId, ids.id, "Secret"] };
    },
    call: async (fn: Fn, otherUserId: string) => {
      expect(await db.transaction((tx) => call(fn, tx, otherUserId, ids))).toBeFalsy();
    },
    snapshot: (userId: string) => db.select().from(listColumns).where(eq(listColumns.userId, userId)),
  };
}

const now = new Date();
describeIsolation(inTransaction, {
  lockListAndInbox: trashCase(true, (fn, tx, userId, listId) => fn(tx, userId, listId)),
  lockEveryList: trashCase(true, (fn, tx, userId) => fn(tx, userId)),
  moveListToTrash: trashCase(false, (fn, tx, userId, listId) => fn(tx, userId, listId, now)),
  takeListOutOfTrash: trashCase(true, (fn, tx, userId, listId) => fn(tx, userId, listId)),
  deleteTrashedList: trashCase(true, (fn, tx, userId, listId) => fn(tx, userId, listId)),
  deleteTrashedLists: trashCase(true, (fn, tx, userId) => fn(tx, userId)),
  getTrashedLists: trashCase(true, (fn, tx, userId) => fn(tx, userId, undefined, 10)),
  getListNames: trashCase(true, async (fn, tx, userId, listId) => [...(await fn(tx, userId, [listId]))]),
  hasColumn: columnCase((fn, tx, userId, { listId, id }) => fn(tx, userId, listId, id)),
  lockColumnList: columnCase((fn, tx, userId, { id }) => fn(tx, userId, id)),
  deleteEmptyColumn: columnCase((fn, tx, userId, { id }) => fn(tx, userId, id)),
  getListState: trashCase(true, (fn, tx, userId, listId) => fn(tx, userId, listId)),
  ensureInbox: trashCase(false, (fn, tx, userId) => fn(tx, userId)),
  getColumnList: columnCase((fn, tx, userId, { id }) => fn(tx, userId, id)),
  hasList: listCase((fn, userId, listId) => fn(db, userId, listId)),
  lockLists: listCase((fn, userId, listId) => db.transaction((tx) => fn(tx, userId, [listId]))),
});
