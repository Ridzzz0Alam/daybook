import { setTimeout as sleep } from "node:timers/promises";
import { asc, eq } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { listColumns, lists } from "@/modules/lists/db/schema";
import { deleteEmptyColumn, lockLists } from "@/modules/lists/service/in-transaction";
import { describeIsolation } from "@/test/tenancy";
import { tasks } from "../db/schema";
import * as board from "./board";
import { getOpenTasks } from "./task-pages";
import { createTask, moveTask } from "./tasks";
import { db, deleteUsers, invalid, missing, newUser, orderOf, rowsOf, seedList, seedTasks } from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

vi.mock("@/modules/lists/service/in-transaction", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/modules/lists/service/in-transaction")>();
  return { ...original, deleteEmptyColumn: vi.fn(original.deleteEmptyColumn) };
});

const { deleteColumn, FIRST_IN_COLUMN, getBoard } = board;

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

async function seedColumn(userId: string, listId: string, name: string): Promise<string> {
  const id = uuidv7();
  await db.insert(listColumns).values({ id, userId, listId, name, position: "a0" });
  return id;
}

/** Tasks A to D in one list: B and D in the column "Doing", the others in none. "Empty" has no tasks. */
async function seedBoard() {
  const userId = await newUser();
  const listId = await seedList(userId);
  const [doing, empty] = [await seedColumn(userId, listId, "Doing"), await seedColumn(userId, listId, "Empty")];
  const ids = await seedTasks(userId, listId, ["A", "B", "C", "D"]);
  for (const id of [ids.B, ids.D]) await db.update(tasks).set({ columnId: doing }).where(eq(tasks.id, id));
  return { userId, listId, doing, empty, ids };
}

const columnsOf = (userId: string) =>
  db.select().from(listColumns).where(eq(listColumns.userId, userId)).orderBy(asc(listColumns.id));
const rowOf = async (userId: string, id: string) => (await rowsOf(userId)).find((row) => row.id === id);

describe("getBoard", () => {
  it("gives the first tasks of each column with its count, and getOpenTasks gives the rest", async () => {
    const { userId, listId, doing, ids } = await seedBoard();
    const count = FIRST_IN_COLUMN + 5;
    const rows = generateNKeysBetween("a5", null, count).map((position, index) => ({
      id: uuidv7(), userId, listId, columnId: doing, title: `${index}`, position,
    }));
    await db.insert(tasks).values(rows);
    // None of these count.
    await seedTasks(userId, listId, ["done"], { columnId: doing, completedAt: new Date() });
    await seedTasks(userId, listId, ["deleted"], { columnId: doing, deletedAt: new Date(), deletionId: uuidv7() });
    await seedTasks(userId, listId, ["subtask"], { parentId: ids.B });

    const result = await getBoard(userId, { listId });
    if (!result.ok) throw new Error(result.error);

    expect(result.columns).toHaveLength(2);
    const none = result.columns.find((column) => column.columnId === null);
    const long = result.columns.find((column) => column.columnId === doing);
    expect(none).toMatchObject({ count: 2, next: null, tasks: [{ id: ids.A }, { id: ids.C }] });
    expect(long).toMatchObject({ count: count + 2, tasks: { length: FIRST_IN_COLUMN } });
    expect(long?.tasks[0]).toMatchObject({ id: ids.B, columnId: doing, subtaskCount: 1 });

    const rest = await getOpenTasks(userId, { listId, columnId: doing, after: long?.next });
    expect(rest).toMatchObject({ ok: true, next: null });
    const all = [...(long?.tasks ?? []), ...(rest.ok ? rest.tasks : [])].map(({ id }) => id);
    expect(all).toEqual([ids.B, ids.D, ...rows.map(({ id }) => id)]);
    expect(await getOpenTasks(userId, { listId, columnId: null })).toMatchObject({ tasks: [{ id: ids.A }, { id: ids.C }] });
  });

  it("refuses a list or column that is not there", async () => {
    const [mine, theirs] = await Promise.all([seedBoard(), seedBoard()]);
    const otherList = await seedList(mine.userId, "a1");

    for (const listId of [uuidv7(), theirs.listId]) expect(await getBoard(mine.userId, { listId })).toEqual(missing);
    expect(await getBoard(mine.userId, { listId: "1" })).toEqual(invalid("listId"));
    for (const columnId of [uuidv7(), theirs.doing]) {
      expect(await getOpenTasks(mine.userId, { listId: mine.listId, columnId })).toEqual(missing);
    }
    expect(await getOpenTasks(mine.userId, { listId: otherList, columnId: mine.doing })).toEqual(missing);
  });
});

describe("moveTask with a column", () => {
  it("saves column and position together, and writes only that task", async () => {
    const { userId, doing, ids } = await seedBoard();
    const before = await rowsOf(userId);

    const result = await moveTask(userId, { id: ids.A, columnId: doing, target: { place: "after", id: ids.B } });

    expect(await orderOf(userId)).toBe("BACD");
    const moved = await rowOf(userId, ids.A);
    expect(moved?.columnId).toBe(doing);
    expect(result).toEqual({ ok: true, position: moved?.position });
    expect((await rowsOf(userId)).filter(({ id }) => id !== ids.A)).toEqual(before.filter(({ id }) => id !== ids.A));
  });

  it("keeps the place without a target, and the column without one", async () => {
    const { userId, empty, ids } = await seedBoard();

    expect(await moveTask(userId, { id: ids.B, columnId: empty })).toEqual({ ok: true, position: "a1" });
    expect(await rowOf(userId, ids.B)).toMatchObject({ columnId: empty, position: "a1" });
    await moveTask(userId, { id: ids.B, target: { place: "start" } });
    expect((await rowOf(userId, ids.B))?.columnId).toBe(empty);
    await moveTask(userId, { id: ids.B, columnId: null });
    expect((await rowOf(userId, ids.B))?.columnId).toBeNull();
    expect(await orderOf(userId)).toBe("BACD");
  });

  it("changes neither when the column or the neighbour is wrong, or when it is a subtask", async () => {
    const [mine, theirs] = await Promise.all([seedBoard(), seedBoard()]);
    const { userId, listId, doing, ids } = mine;
    const elsewhere = await seedColumn(userId, await seedList(userId, "a1"), "Elsewhere");
    const { sub } = await seedTasks(userId, listId, ["sub"], { parentId: ids.A });
    const before = await rowsOf(userId);
    const target = { place: "start" };

    for (const columnId of [uuidv7(), theirs.doing, elsewhere]) {
      expect(await moveTask(userId, { id: ids.A, columnId, target })).toEqual(missing);
    }
    expect(await moveTask(userId, { id: ids.A, columnId: doing, target: { place: "after", id: uuidv7() } })).toEqual(missing);
    for (const columnId of [doing, null]) expect(await moveTask(userId, { id: sub, columnId })).toEqual(missing);
    expect(await moveTask(userId, { id: ids.A })).toEqual(invalid("input"));
    expect(await rowsOf(userId)).toEqual(before);
  });
});

it("createTask adds to the end of a column, and refuses a column that is not of this list", async () => {
  const { userId, listId, doing } = await seedBoard();
  const elsewhere = await seedColumn(userId, await seedList(userId, "a1"), "Elsewhere");
  const input = { id: uuidv7(), listId, title: "E", columnId: doing, place: "end" };

  expect(await createTask(userId, { ...input, columnId: elsewhere })).toEqual(missing);
  expect(await createTask(userId, input)).toMatchObject({ ok: true, task: { columnId: doing } });
  expect(await orderOf(userId)).toBe("ABCDE");
});

describe("deleteColumn", () => {
  it("keeps its tasks in their order, completed and deleted ones too", async () => {
    const { userId, listId, doing, empty, ids } = await seedBoard();
    const extra = [
      await seedTasks(userId, listId, ["E"], { columnId: doing, position: "a4", completedAt: new Date() }),
      await seedTasks(userId, listId, ["F"], { columnId: doing, position: "a5", deletedAt: new Date(), deletionId: uuidv7() }),
    ];
    await moveTask(userId, { id: ids.A, columnId: empty });

    expect(await deleteColumn(userId, { id: doing })).toEqual({ ok: true });

    expect(await orderOf(userId)).toBe("ABCDEF");
    expect(extra).toHaveLength(2);
    expect((await rowsOf(userId)).filter((row) => row.columnId !== null).map((row) => row.title)).toEqual(["A"]);
    expect((await columnsOf(userId)).map((column) => column.id)).toEqual([empty]);
    expect(await deleteColumn(userId, { id: doing })).toEqual(missing);
  });

  it("changes nothing when it fails halfway", async () => {
    const { userId, doing } = await seedBoard();
    const before = [await rowsOf(userId), await columnsOf(userId)];
    vi.mocked(deleteEmptyColumn).mockRejectedValueOnce(new Error("halfway"));

    await expect(deleteColumn(userId, { id: doing })).rejects.toThrow("halfway");

    expect([await rowsOf(userId), await columnsOf(userId)]).toEqual(before);
  });

  it("waits for a move into the column, and takes that task along", async () => {
    const { userId, listId, doing, ids } = await seedBoard();
    let deleting: Promise<unknown> | undefined;
    await db.transaction(async (tx) => {
      await lockLists(tx, userId, [listId]);
      deleting = deleteColumn(userId, { id: doing });
      // Long enough for the call to finish if it did not wait.
      await sleep(500);
      await tx.update(tasks).set({ columnId: doing }).where(eq(tasks.id, ids.A));
    });

    expect(await deleting).toEqual({ ok: true });
    expect((await rowsOf(userId)).every((row) => row.columnId === null)).toBe(true);
  });

  it("never fails together with moves into the column", async () => {
    const { userId, doing, ids } = await seedBoard();

    const [deleted, ...moves] = await Promise.all([
      deleteColumn(userId, { id: doing }),
      moveTask(userId, { id: ids.A, columnId: doing }),
      moveTask(userId, { id: ids.C, columnId: doing, target: { place: "start" } }),
    ]);

    expect(deleted).toEqual({ ok: true });
    for (const move of moves) expect(move.ok || move.error).toSatisfy((value) => value === true || value === "not_found");
    expect((await rowsOf(userId)).every((row) => row.columnId === null)).toBe(true);
  });

  it("refuses a column that is unknown, another user's, or of a list in the trash", async () => {
    const [mine, theirs] = await Promise.all([seedBoard(), seedBoard()]);
    await db.update(lists).set({ deletedAt: new Date(), deletionId: mine.listId }).where(eq(lists.id, mine.listId));

    for (const id of [uuidv7(), theirs.doing, mine.doing]) expect(await deleteColumn(mine.userId, { id })).toEqual(missing);
    expect(await deleteColumn(mine.userId, { id: "1" })).toEqual(invalid("id"));
    expect(await columnsOf(mine.userId)).toHaveLength(2);
  });
});

/** The owner has a task in a column; `call` aims at the list or the column. */
function boardCase<Fn>(call: (fn: Fn, otherUserId: string, ids: { listId: string; columnId: string }) => Promise<unknown>) {
  let ids = { listId: "", columnId: "" };
  return {
    seed: async (userId: string) => {
      const listId = await seedList(userId);
      ids = { listId, columnId: await seedColumn(userId, listId, "Secret column") };
      await seedTasks(userId, listId, ["Secret"], { columnId: ids.columnId });
      return { markers: ["Secret", "Secret column", ids.columnId, listId] };
    },
    call: (fn: Fn, otherUserId: string) => call(fn, otherUserId, ids),
    snapshot: async (userId: string) => [await rowsOf(userId), await columnsOf(userId)],
  };
}

describeIsolation(board, {
  getBoard: boardCase((fn, userId, { listId }) => fn(userId, { listId })),
  deleteColumn: boardCase((fn, userId, { columnId }) => fn(userId, { id: columnId })),
});
