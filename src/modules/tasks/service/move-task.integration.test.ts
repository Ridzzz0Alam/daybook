import { setTimeout as sleep } from "node:timers/promises";
import { eq } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { listColumns } from "@/modules/lists/db/schema";
import { lockLists } from "@/modules/lists/service/in-transaction";
import { updateSubtasksList } from "../db/queries";
import { tasks } from "../db/schema";
import { getOpenTasks } from "./task-pages";
import { createSubtask, createTask, moveTask, moveTaskToList } from "./tasks";
import { db, deleteUsers, invalid, missing, newUser, orderOf, rowsOf, seedList, seedTasks } from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

vi.mock("../db/queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("../db/queries")>();
  return { ...original, updateSubtasksList: vi.fn(original.updateSubtasksList) };
});

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

async function seedOrder() {
  const userId = await newUser();
  const listId = await seedList(userId);
  return { userId, listId, ids: await seedTasks(userId, listId, ["A", "B", "C", "D"]) };
}

const placesOf = async (userId: string) => new Set((await rowsOf(userId)).map((row) => row.position)).size;

describe("moveTask", () => {
  it.each([
    ["after another", "A", "after", "B", "BACD"],
    ["before another", "D", "before", "B", "ADBC"],
    ["to the start", "C", "start", undefined, "CABD"],
    ["to the end", "B", "end", undefined, "ACDB"],
  ] as const)("moves a task %s, and writes only its row", async (_what, moving, place, neighbour, expected) => {
    const { userId, ids } = await seedOrder();
    const before = await rowsOf(userId);
    const target = neighbour ? { place, id: ids[neighbour] } : { place };

    const result = await moveTask(userId, { id: ids[moving], target });

    expect(await orderOf(userId)).toBe(expected);
    const after = await rowsOf(userId);
    expect(result).toEqual({ ok: true, position: after.find((row) => row.id === ids[moving])?.position });
    expect(after.filter((row) => row.id !== ids[moving])).toEqual(before.filter((row) => row.id !== ids[moving]));
  });

  it("orders subtasks within their parent, and refuses a neighbour from outside it", async () => {
    const { userId, listId, ids } = await seedOrder();
    const subs = await seedTasks(userId, listId, ["a", "b"], { parentId: ids.A });
    const { other } = await seedTasks(userId, listId, ["other"], { parentId: ids.B });

    expect(await moveTask(userId, { id: subs.b, target: { place: "before", id: subs.a } })).toMatchObject({ ok: true });
    for (const id of [ids.A, ids.C, other]) {
      expect(await moveTask(userId, { id: subs.b, target: { place: "after", id } })).toEqual(missing);
    }
    expect(await moveTask(userId, { id: ids.C, target: { place: "after", id: subs.a } })).toEqual(missing);

    const [a, b] = (await rowsOf(userId)).filter((row) => row.parentId === ids.A);
    expect((b?.position ?? "") < (a?.position ?? "")).toBe(true);
  });

  it("does not take the place of a completed or a deleted task", async () => {
    const { userId, ids } = await seedOrder();
    await db.update(tasks).set({ completedAt: new Date() }).where(eq(tasks.id, ids.B));
    await db.update(tasks).set({ deletedAt: new Date(), deletionId: ids.C }).where(eq(tasks.id, ids.C));

    await moveTask(userId, { id: ids.D, target: { place: "after", id: ids.A } });

    expect(await orderOf(userId)).toBe("ADBC");
    expect(await placesOf(userId)).toBe(4);
  });

  it("keeps two tasks moved to the same place at once, in different places", async () => {
    const { userId, ids } = await seedOrder();
    const target = { place: "after", id: ids.A };

    await Promise.all([ids.C, ids.D].map((id) => moveTask(userId, { id, target })));

    expect(["ACDB", "ADCB"]).toContain(await orderOf(userId));
    expect(await placesOf(userId)).toBe(4);
  });

  it("refuses a target or task that is not there, and changes nothing", async () => {
    const [mine, theirs] = await Promise.all([seedOrder(), seedOrder()]);
    const { gone } = await seedTasks(mine.userId, mine.listId, ["gone"], { deletedAt: new Date(), deletionId: uuidv7() });
    const elsewhere = await seedTasks(mine.userId, await seedList(mine.userId, "a1"), ["Elsewhere"]);
    const before = await rowsOf(mine.userId);
    const id = mine.ids.A;

    for (const neighbour of [uuidv7(), gone, theirs.ids.A, elsewhere.Elsewhere, id]) {
      expect(await moveTask(mine.userId, { id, target: { place: "after", id: neighbour } })).toEqual(missing);
    }
    for (const moving of [uuidv7(), gone, theirs.ids.A]) {
      expect(await moveTask(mine.userId, { id: moving, target: { place: "end" } })).toEqual(missing);
    }
    expect(await moveTask(mine.userId, { id, target: { place: "top" } })).toEqual(invalid("target"));
    expect(await rowsOf(mine.userId)).toEqual(before);
  });

  // Moving 1,000 times through the service takes minutes of round trips. These keys are the ones it would write.
  it("keeps the order after 1,000 moves into one gap", async () => {
    const userId = await newUser();
    const listId = await seedList(userId);
    const { First } = await seedTasks(userId, listId, ["First", "Last"]);
    const keys: string[] = [];
    for (let move = 0; move < 1_000; move++) keys.unshift(generateKeyBetween("a0", keys[0] ?? "a1"));
    const crowd = keys.map((position, index) => ({ id: uuidv7(), userId, listId, title: `${index}`, position }));
    await db.insert(tasks).values(crowd);
    const { Extra } = await seedTasks(userId, listId, ["Extra"], { position: "a2" });

    await moveTask(userId, { id: Extra, target: { place: "after", id: First } });

    const titles: string[] = [];
    let after: unknown;
    do {
      const page = await getOpenTasks(userId, { listId, after });
      if (!page.ok) throw new Error(page.error);
      titles.push(...page.tasks.map((task) => task.title));
      after = page.next ?? undefined;
    } while (after);
    expect(titles).toEqual(["First", "Extra", ...crowd.map((task) => task.title), "Last"]);
    // Recorded in DEVLOG. A longer key would mean that the package changed how it picks them.
    expect(Math.max(...keys.map((key) => key.length))).toBeLessThanOrEqual(200);
  });
});

describe("moveTaskToList", () => {
  async function seedMove() {
    const { userId, listId, ids } = await seedOrder();
    const toId = await seedList(userId, "a1");
    await seedTasks(userId, toId, ["X"]);
    const subs = await seedTasks(userId, listId, ["a", "b"], { parentId: ids.B });
    await db.update(tasks).set({ deletedAt: new Date(), deletionId: subs.b }).where(eq(tasks.id, subs.b));
    return { userId, listId, toId, ids, subs };
  }

  it("moves a task to the top, with all its subtasks, and out of its board column", async () => {
    const { userId, listId, toId, ids } = await seedMove();
    const columnId = uuidv7();
    await db.insert(listColumns).values({ id: columnId, userId, listId, name: "Doing", position: "a0" });
    await db.update(tasks).set({ columnId }).where(eq(tasks.id, ids.B));

    const result = await moveTaskToList(userId, { id: ids.B, listId: toId });

    const moved = (await rowsOf(userId)).filter((row) => row.listId === toId);
    expect(moved.map((row) => row.title).sort()).toEqual(["B", "X", "a", "b"]);
    const [b, x] = ["B", "X"].map((title) => moved.find((row) => row.title === title));
    expect(b?.columnId).toBeNull();
    expect(result).toEqual({ ok: true, position: b?.position });
    expect((b?.position ?? "") < (x?.position ?? "")).toBe(true);
  });

  it("changes nothing when the task is already there, so a repeated request is safe", async () => {
    const { userId, listId, ids } = await seedMove();
    const before = await rowsOf(userId);

    expect(await moveTaskToList(userId, { id: ids.B, listId })).toEqual({ ok: true, position: "a1" });
    expect(await rowsOf(userId)).toEqual(before);
  });

  it("changes nothing when it fails halfway", async () => {
    const { userId, toId, ids } = await seedMove();
    const before = await rowsOf(userId);
    vi.mocked(updateSubtasksList).mockRejectedValueOnce(new Error("halfway"));

    await expect(moveTaskToList(userId, { id: ids.B, listId: toId })).rejects.toThrow("halfway");

    expect(await rowsOf(userId)).toEqual(before);
  });

  it("refuses a subtask, and a list that is unknown or another user's", async () => {
    const [mine, otherId] = await Promise.all([seedMove(), newUser()]);
    const theirList = await seedList(otherId);
    const before = await rowsOf(mine.userId);

    expect(await moveTaskToList(mine.userId, { id: mine.subs.a, listId: mine.toId })).toEqual(missing);
    for (const listId of [uuidv7(), theirList]) {
      expect(await moveTaskToList(mine.userId, { id: mine.ids.B, listId })).toEqual(missing);
    }
    expect(await rowsOf(mine.userId)).toEqual(before);
  });
});

/** Holds the list's lock while `call` runs, then lets `change` write what `call` must see. */
async function duringLock<Result>(
  { userId, listId }: { userId: string; listId: string },
  call: () => Promise<Result>,
  change: (tx: Parameters<typeof lockLists>[0]) => Promise<unknown>,
): Promise<Result> {
  let pending: Promise<Result> | undefined;
  await db.transaction(async (tx) => {
    await lockLists(tx, userId, [listId]);
    pending = call();
    // Long enough for the call to finish if it did not wait.
    await sleep(500);
    await change(tx);
  });
  if (!pending) throw new Error("the call did not start");
  return pending;
}

describe("the lock on a list", () => {
  it("makes a move wait for another move, and not take the same place", async () => {
    const { userId, listId, ids } = await seedOrder();

    await duringLock(
      { userId, listId },
      () => moveTask(userId, { id: ids.C, target: { place: "after", id: ids.A } }),
      (tx) => tx.update(tasks).set({ position: generateKeyBetween("a0", "a1") }).where(eq(tasks.id, ids.D)),
    );

    expect(await orderOf(userId)).toBe("ACDB");
    expect(await placesOf(userId)).toBe(4);
  });

  it("makes a new task wait, and not take the same place", async () => {
    const { userId, listId, ids } = await seedOrder();

    await duringLock(
      { userId, listId },
      () => createTask(userId, { id: uuidv7(), listId, title: "N" }),
      (tx) => tx.update(tasks).set({ position: generateKeyBetween(null, "a0") }).where(eq(tasks.id, ids.D)),
    );

    expect(await orderOf(userId)).toBe("NDABC");
    expect(await placesOf(userId)).toBe(5);
  });

  it("puts a new subtask in the list its parent has just moved to", async () => {
    const { userId, listId, ids } = await seedOrder();
    const toId = await seedList(userId, "a1");

    const result = await duringLock(
      { userId, listId },
      () => createSubtask(userId, { id: uuidv7(), parentId: ids.A, title: "sub" }),
      (tx) => tx.update(tasks).set({ listId: toId }).where(eq(tasks.id, ids.A)),
    );

    expect(result).toMatchObject({ ok: true, task: { listId: toId } });
  });

  it("also waits for the list that the task moved to in the meantime", async () => {
    const { userId, listId, ids } = await seedOrder();
    const toId = await seedList(userId, "a1");
    const { X } = await seedTasks(userId, toId, ["X"]);
    let move: Promise<unknown> | undefined;

    await db.transaction(async (holdsNewList) => {
      await lockLists(holdsNewList, userId, [toId]);
      await db.transaction(async (holdsOldList) => {
        await lockLists(holdsOldList, userId, [listId]);
        move = moveTask(userId, { id: ids.A, target: { place: "start" } });
        await sleep(500);
        await holdsOldList.update(tasks).set({ listId: toId, position: "a5" }).where(eq(tasks.id, ids.A));
      });
      await sleep(500);
      await holdsNewList.update(tasks).set({ position: generateKeyBetween(null, "a0") }).where(eq(tasks.id, X));
    });

    expect(await move).toMatchObject({ ok: true });
    const rows = await rowsOf(userId);
    const [a, x] = [ids.A, X].map((id) => rows.find((row) => row.id === id)?.position ?? "");
    expect(a && x && a < x).toBe(true);
  });

  it("does not deadlock when tasks cross between two lists", async () => {
    const { userId, listId, ids } = await seedOrder();
    const toId = await seedList(userId, "a1");
    const there = await seedTasks(userId, toId, ["X", "Y"]);

    const results = await Promise.all([
      moveTaskToList(userId, { id: ids.A, listId: toId }),
      moveTaskToList(userId, { id: there.X, listId }),
      moveTaskToList(userId, { id: ids.B, listId: toId }),
      moveTaskToList(userId, { id: there.Y, listId }),
    ]);

    expect(results.every((result) => result.ok)).toBe(true);
    const inList = (await rowsOf(userId)).filter((row) => row.listId === listId).map((row) => row.title);
    expect(inList.sort()).toEqual(["C", "D", "X", "Y"]);
  });
});
