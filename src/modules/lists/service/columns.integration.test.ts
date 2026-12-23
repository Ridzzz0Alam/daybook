import { asc, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { describeIsolation } from "@/test/tenancy";
import { createTestDb } from "@/test/test-database";
import { listColumns, lists } from "../db/schema";
import * as columnsService from "./columns";
import { getListOverview } from "./lists";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

const { createColumn, moveColumn, renameColumn } = columnsService;
const db = createTestDb();
const userIds: string[] = [];
const missing = { ok: false, error: "not_found" };
const invalid = (field: string) => ({ ok: false, error: "invalid", fields: [field] });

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

/** A list with columns A, B and C, and their ids by name. */
async function seedColumns(userId?: string) {
  const owner = userId ?? (await newUser());
  const listId = uuidv7();
  const ids = { A: uuidv7(), B: uuidv7(), C: uuidv7() };
  await db.insert(lists).values({ id: listId, userId: owner, name: "Work", position: "a0" });
  await db
    .insert(listColumns)
    .values(Object.entries(ids).map(([name, id], index) => ({ id, userId: owner, listId, name, position: `a${index}` })));
  return { userId: owner, listId, ids };
}

const rowsOf = (userId: string) =>
  db.select().from(listColumns).where(eq(listColumns.userId, userId)).orderBy(asc(listColumns.id));
const namesOf = async (userId: string, listId: string) =>
  (await getListOverview(userId)).columns.filter((column) => column.listId === listId).map(({ name }) => name).join("");

describe("createColumn", () => {
  it("adds a trimmed column at the end of its list, once for the same id", async () => {
    const { userId, listId } = await seedColumns();
    const input = { id: uuidv7(), listId, name: " D " };

    const [first, second] = await Promise.all([createColumn(userId, input), createColumn(userId, input)]);

    expect(first).toEqual({ ok: true, column: { ...input, name: "D" } });
    expect(second).toEqual(first);
    expect(await namesOf(userId, listId)).toBe("ABCD");
  });

  it("gives two columns added at once different places", async () => {
    const { userId, listId } = await seedColumns();

    await Promise.all(["D", "E"].map((name) => createColumn(userId, { id: uuidv7(), listId, name })));

    expect(new Set((await rowsOf(userId)).map((row) => row.position)).size).toBe(5);
  });
});

describe("renameColumn and moveColumn", () => {
  it("rename a column", async () => {
    const { userId, listId, ids } = await seedColumns();
    expect(await renameColumn(userId, { id: ids.B, name: " X " })).toEqual({ ok: true });
    expect(await namesOf(userId, listId)).toBe("AXC");
  });

  it.each([
    ["A", "after", "B", "BAC"],
    ["C", "before", "A", "CAB"],
  ] as const)("move %s %s %s", async (moving, place, neighbour, expected) => {
    const { userId, listId, ids } = await seedColumns();
    expect(await moveColumn(userId, { id: ids[moving], target: { place, id: ids[neighbour] } })).toEqual({ ok: true });
    expect(await namesOf(userId, listId)).toBe(expected);
  });
});

it("refuses wrong names, and lists and columns that are not there, and changes nothing", async () => {
  const [mine, theirs] = await Promise.all([seedColumns(), seedColumns()]);
  const { userId, listId, ids } = mine;
  const elsewhere = await seedColumns(userId);
  const trashed = await seedColumns(userId);
  await db.update(lists).set({ deletedAt: new Date(), deletionId: trashed.listId }).where(eq(lists.id, trashed.listId));
  const before = await rowsOf(userId);
  const id = uuidv7();

  for (const name of ["  ", "x".repeat(101), "a\0"]) {
    expect(await createColumn(userId, { id, listId, name })).toEqual(invalid("name"));
    expect(await renameColumn(userId, { id: ids.A, name })).toEqual(invalid("name"));
  }
  for (const wrong of [uuidv7(), theirs.listId, trashed.listId]) {
    expect(await createColumn(userId, { id, listId: wrong, name: "D" })).toEqual(missing);
  }
  for (const wrong of [uuidv7(), theirs.ids.A, trashed.ids.A]) {
    expect(await renameColumn(userId, { id: wrong, name: "D" })).toEqual(missing);
    expect(await moveColumn(userId, { id: wrong, target: { place: "end" } })).toEqual(missing);
  }
  for (const neighbour of [uuidv7(), theirs.ids.A, elsewhere.ids.A, ids.A]) {
    expect(await moveColumn(userId, { id: ids.A, target: { place: "after", id: neighbour } })).toEqual(missing);
  }
  expect(await rowsOf(userId)).toEqual(before);
});

/** The owner has one list with one column; `call` aims at both. */
function columnCase<Fn>(call: (fn: Fn, otherUserId: string, ids: { listId: string; id: string }) => Promise<unknown>) {
  const ids = { listId: uuidv7(), id: uuidv7() };
  const name = `Secret ${ids.id}`;
  return {
    seed: async (userId: string) => {
      await db.insert(lists).values({ id: ids.listId, userId, name: "List", position: "a0" });
      await db.insert(listColumns).values({ id: ids.id, userId, listId: ids.listId, name, position: "a0" });
      return { markers: [ids.listId, ids.id, name] };
    },
    call: (fn: Fn, otherUserId: string) => call(fn, otherUserId, ids),
    snapshot: rowsOf,
  };
}

describeIsolation(columnsService, {
  createColumn: columnCase((fn, userId, { id, listId }) => fn(userId, { id, listId, name: "Mine" })),
  renameColumn: columnCase((fn, userId, { id }) => fn(userId, { id, name: "Mine" })),
  moveColumn: columnCase((fn, userId, { id }) => fn(userId, { id, target: { place: "end" } })),
});
