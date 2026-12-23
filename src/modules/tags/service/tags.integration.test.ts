import { asc, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { describeIsolation, type IsolationCase } from "@/test/tenancy";
import { createTestDb } from "@/test/test-database";
import { tags } from "../db/schema";
import * as inTransaction from "./in-transaction";
import * as tagsService from "./tags";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

const { createTag, deleteTag, getTags, renameTag } = tagsService;
const db = createTestDb();
const userIds: string[] = [];
const missing = { ok: false, error: "not_found" };
const duplicate = { ok: false, error: "duplicate" };
const invalidName = { ok: false, error: "invalid", fields: ["name"] };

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

async function seedTag(userId: string, name: string): Promise<string> {
  const id = uuidv7();
  await db.insert(tags).values({ id, userId, name });
  return id;
}

const rowsOf = (userId: string) => db.select().from(tags).where(eq(tags.userId, userId)).orderBy(asc(tags.id));
const namesOf = async (userId: string) => (await getTags(userId)).map((tag) => tag.name);

describe("createTag", () => {
  it("adds tags without the #, once for each id, and lists them by name whatever the case", async () => {
    const userId = await newUser();
    const id = uuidv7();
    for (let i = 0; i < 2; i += 1) {
      expect(await createTag(userId, { id, name: " #home " })).toEqual({ ok: true, tag: { id, name: "home" } });
    }
    for (const name of ["Work", "Errands", "café"]) await createTag(userId, { id: uuidv7(), name });
    expect(await namesOf(userId)).toEqual(["café", "Errands", "home", "Work"]);
  });

  it("refuses a name that differs only in case, but not one of another user", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);
    await seedTag(userId, "Home");
    for (const name of ["Home", "hOME", "#home"]) {
      expect(await createTag(userId, { id: uuidv7(), name })).toEqual(duplicate);
    }
    expect(await createTag(otherId, { id: uuidv7(), name: "home" })).toMatchObject({ ok: true });
    expect(await namesOf(userId)).toEqual(["Home"]);
  });

  it("gives a name to one of two requests at the same time", async () => {
    const userId = await newUser();
    const results = await Promise.all(["home", "HOME"].map((name) => createTag(userId, { id: uuidv7(), name })));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results).toContainEqual(duplicate);
  });

  it("rejects an empty name and another user's id, and stores nothing", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);
    const theirs = await seedTag(otherId, "theirs");
    expect(await createTag(userId, { id: uuidv7(), name: "#" })).toEqual(invalidName);
    expect(await createTag(userId, { id: theirs, name: "mine" })).toEqual(missing);
    expect(await rowsOf(userId)).toEqual([]);
  });
});

describe("renameTag", () => {
  it("renames, also to another case of the same name", async () => {
    const userId = await newUser();
    const id = await seedTag(userId, "home");
    for (const [name, saved] of [["#Home", "Home"], ["House", "House"]]) {
      expect(await renameTag(userId, { id, name })).toEqual({ ok: true });
      expect(await namesOf(userId)).toEqual([saved]);
    }
  });

  it("refuses the name of another tag, an empty one and an unknown tag", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);
    const id = await seedTag(userId, "home");
    await seedTag(userId, "Work");
    const theirs = await seedTag(otherId, "theirs");
    expect(await renameTag(userId, { id, name: "work" })).toEqual(duplicate);
    expect(await renameTag(userId, { id, name: "#" })).toEqual(invalidName);
    for (const other of [theirs, uuidv7()]) expect(await renameTag(userId, { id: other, name: "x" })).toEqual(missing);
    expect(await namesOf(userId)).toEqual(["home", "Work"]);
  });
});

describe("deleteTag", () => {
  it("deletes one tag, and answers not_found for one that is not there", async () => {
    const userId = await newUser();
    const id = await seedTag(userId, "home");
    await seedTag(userId, "work");
    expect(await deleteTag(userId, { id })).toEqual({ ok: true });
    expect(await deleteTag(userId, { id })).toEqual(missing);
    expect(await namesOf(userId)).toEqual(["work"]);
  });
});

function tagCase<Fn>(call: (fn: Fn, otherUserId: string, id: string) => Promise<unknown>): IsolationCase<Fn> {
  let id = "";
  return {
    async seed(userId) {
      id = await seedTag(userId, "private-tag");
      return { markers: [id, "private-tag"] };
    },
    call: (fn, otherUserId) => call(fn, otherUserId, id),
    snapshot: rowsOf,
  };
}

describeIsolation(tagsService, {
  getTags: tagCase((fn, userId) => fn(userId)),
  createTag: tagCase((fn, userId, id) => fn(userId, { id, name: "mine" })),
  renameTag: tagCase((fn, userId, id) => fn(userId, { id, name: "mine" })),
  deleteTag: tagCase((fn, userId, id) => fn(userId, { id })),
});

describeIsolation(inTransaction, {
  hasTag: tagCase((fn, userId, id) => fn(db, userId, id)),
  holdTag: tagCase((fn, userId, id) => fn(db, userId, id)),
});
