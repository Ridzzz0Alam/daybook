import { setTimeout as sleep } from "node:timers/promises";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { describeIsolation } from "@/test/tenancy";
import { createTestDb } from "@/test/test-database";
import { deleteFolderRow, lockListOrder } from "../db/queries";
import { folders, lists } from "../db/schema";
import * as foldersService from "./folders";
import { getListOverview } from "./lists";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

// The real queries; one test makes `deleteFolderRow` fail.
vi.mock("../db/queries", async (importOriginal) => {
  const queries = await importOriginal<typeof import("../db/queries")>();
  return { ...queries, deleteFolderRow: vi.fn(queries.deleteFolderRow) };
});

const { createFolder, deleteFolder, moveFolder, renameFolder } = foldersService;
const db = createTestDb();
const userIds: string[] = [];
const missing = { ok: false, error: "not_found" };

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

/** Writes folders straight to the table, in this order, and returns their ids by name. */
async function seedFolders<Name extends string>(userId: string, ...names: Name[]): Promise<Record<Name, string>> {
  const rows = names.map((name, index) => ({ id: uuidv7(), userId, name, position: `a${index}` }));
  await db.insert(folders).values(rows);
  return Object.fromEntries(rows.map((row) => [row.name, row.id])) as Record<Name, string>;
}

const foldersOf = (userId: string) => db.select().from(folders).where(eq(folders.userId, userId)).orderBy(folders.id);
const listsOf = (userId: string) => db.select().from(lists).where(eq(lists.userId, userId)).orderBy(lists.id);
const namesOf = async (userId: string) => (await getListOverview(userId)).folders.map((folder) => folder.name);

describe("createFolder", () => {
  it("adds folders at the end, trimmed, once for each id", async () => {
    const userId = await newUser();
    const id = uuidv7();

    expect(await createFolder(userId, { id, name: " Work " })).toEqual({ ok: true, folder: { id, name: "Work" } });
    expect(await createFolder(userId, { id, name: "Work" })).toEqual({ ok: true, folder: { id, name: "Work" } });
    await createFolder(userId, { id: uuidv7(), name: "Home" });

    expect(await namesOf(userId)).toEqual(["Work", "Home"]);
  });

  it("rejects an invalid name and another user's id, and stores nothing", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);
    const { Theirs } = await seedFolders(otherId, "Theirs");

    expect(await createFolder(userId, { id: uuidv7(), name: "" })).toEqual({
      ok: false,
      error: "invalid",
      fields: ["name"],
    });
    expect(await createFolder(userId, { id: Theirs, name: "Mine" })).toEqual(missing);
    expect(await foldersOf(userId)).toEqual([]);
  });
});

describe("renameFolder", () => {
  it("saves the trimmed name, and refuses an invalid one", async () => {
    const userId = await newUser();
    const { Work } = await seedFolders(userId, "Work");

    expect(await renameFolder(userId, { id: Work, name: " Office " })).toEqual({ ok: true });
    expect(await renameFolder(userId, { id: Work, name: " " })).toEqual({ ok: false, error: "invalid", fields: ["name"] });
    expect(await namesOf(userId)).toEqual(["Office"]);
  });
});

describe("moveFolder", () => {
  it("puts a folder before, after or behind the others", async () => {
    const userId = await newUser();
    const ids = await seedFolders(userId, "A", "B", "C");

    expect(await moveFolder(userId, { id: ids.C, target: { place: "before", id: ids.A } })).toEqual({ ok: true });
    expect(await namesOf(userId)).toEqual(["C", "A", "B"]);
    await moveFolder(userId, { id: ids.C, target: { place: "after", id: ids.A } });
    expect(await namesOf(userId)).toEqual(["A", "C", "B"]);
    await moveFolder(userId, { id: ids.A, target: { place: "end" } });
    expect(await namesOf(userId)).toEqual(["C", "B", "A"]);
  });

  it("refuses another user's folder as the target", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);
    const { Mine } = await seedFolders(userId, "Mine");
    const { Theirs } = await seedFolders(otherId, "Theirs");

    expect(await moveFolder(userId, { id: Mine, target: { place: "after", id: Theirs } })).toEqual(missing);
  });
});

describe("deleteFolder", () => {
  /** A folder with two lists, one of them in the trash, next to a list in no folder. */
  async function seedFullFolder() {
    const userId = await newUser();
    const { Work: folderId } = await seedFolders(userId, "Work");
    const goneId = uuidv7();
    await db.insert(lists).values([
      { id: uuidv7(), userId, name: "Outside", position: "a0" },
      { id: uuidv7(), userId, name: "Inside", position: "a1", folderId },
      { id: goneId, userId, name: "Gone", position: "a2", folderId, deletedAt: new Date(), deletionId: goneId },
    ]);
    return { userId, folderId };
  }

  it("keeps the folder's lists, in the same order and outside any folder", async () => {
    const { userId, folderId } = await seedFullFolder();

    expect(await deleteFolder(userId, { id: folderId })).toEqual({ ok: true });

    const overview = await getListOverview(userId);
    expect(overview.folders).toEqual([]);
    expect(overview.lists.map((list) => [list.name, list.folderId])).toEqual([
      ["Outside", null],
      ["Inside", null],
    ]);
    const gone = (await listsOf(userId)).find((list) => list.name === "Gone");
    expect(gone).toMatchObject({ folderId: null, deletedAt: expect.any(Date) });
  });

  it("changes nothing when it fails halfway", async () => {
    const { userId, folderId } = await seedFullFolder();
    const before = [await foldersOf(userId), await listsOf(userId)];
    vi.mocked(deleteFolderRow).mockRejectedValueOnce(new Error("halfway"));

    await expect(deleteFolder(userId, { id: folderId })).rejects.toThrow("halfway");

    expect([await foldersOf(userId), await listsOf(userId)]).toEqual(before);
  });

  it("waits for a list that is moving into the folder, and keeps it", async () => {
    const { userId, folderId } = await seedFullFolder();
    let deletion: Promise<unknown> | undefined;

    await db.transaction(async (tx) => {
      await lockListOrder(tx, userId);
      deletion = deleteFolder(userId, { id: folderId });
      // Long enough for the deletion to finish if it did not wait. This update would then name a missing folder.
      await sleep(500);
      await tx.update(lists).set({ folderId }).where(eq(lists.userId, userId));
    });

    expect(await deletion).toEqual({ ok: true });
    expect((await listsOf(userId)).map((list) => list.folderId)).toEqual([null, null, null]);
  });

  it("answers an id that does not exist", async () => {
    expect(await deleteFolder(await newUser(), { id: uuidv7() })).toEqual(missing);
  });
});

/** A case whose owner has one folder with a list in it; `call` aims at the folder. */
function folderCase<Fn>(call: (fn: Fn, otherUserId: string, folderId: string) => Promise<unknown>) {
  const folderId = uuidv7();
  return {
    seed: async (userId: string) => {
      await db.insert(folders).values({ id: folderId, userId, name: "Secret", position: "a0" });
      await db.insert(lists).values({ id: uuidv7(), userId, folderId, name: "Inside", position: "a0" });
      return { markers: [folderId, "Secret"] };
    },
    call: (fn: Fn, otherUserId: string) => call(fn, otherUserId, folderId),
    snapshot: async (userId: string) => [await foldersOf(userId), await listsOf(userId)],
  };
}

describeIsolation(foldersService, {
  createFolder: folderCase((fn, userId, id) => fn(userId, { id, name: "Mine" })),
  renameFolder: folderCase((fn, userId, id) => fn(userId, { id, name: "Mine" })),
  moveFolder: folderCase((fn, userId, id) => fn(userId, { id, target: { place: "end" } })),
  deleteFolder: folderCase((fn, userId, id) => fn(userId, { id })),
});
