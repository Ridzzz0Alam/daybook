import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { describeIsolation } from "@/test/tenancy";
import { createTestDb } from "@/test/test-database";
import { lists } from "../db/schema";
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

describeIsolation(inTransaction, {
  hasList: listCase((fn, userId, listId) => fn(db, userId, listId)),
  lockLists: listCase((fn, userId, listId) => db.transaction((tx) => fn(tx, userId, [listId]))),
});
