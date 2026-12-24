import { eq } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import type { ServiceResult } from "@/lib/service-result";
import { describeIsolation, type IsolationCase } from "@/test/tenancy";
import type { Task } from "../domain/tasks";
import { tasks } from "../db/schema";
import * as pages from "./task-pages";
import { completeTask, createTask, moveTask } from "./tasks";
import {
  db,
  deleteUsers,
  everythingOf,
  invalid,
  missing,
  newUser,
  rowsOf,
  seedList,
  seedRepeating,
  seedTag,
  seedTasks,
  taskTagsOf,
} from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

const { getCompletedTaskCount, getCompletedTasks, getOpenTaskCounts, getOpenTasks, getTask, PAGE_SIZE } = pages;

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

const COUNT = 2 * PAGE_SIZE + 50;

/** A list with more than two pages of tasks, in order, plus a subtask and a deleted task that pages must leave out. */
async function seedLongList(extra: (index: number) => Partial<typeof tasks.$inferInsert> = () => ({})) {
  const userId = await newUser();
  const listId = await seedList(userId);
  const keys = generateNKeysBetween(null, null, COUNT);
  const rows = keys.map((position, index) => ({
    id: uuidv7(),
    userId,
    listId,
    title: `${index}`,
    position,
    ...extra(index),
  }));
  await db.insert(tasks).values(rows);
  const hidden = { ...extra(0), position: "a0V" };
  await seedTasks(userId, listId, ["subtask"], { ...hidden, parentId: rows[0]?.id });
  await seedTasks(userId, listId, ["deleted"], { ...hidden, deletedAt: new Date(), deletionId: uuidv7() });
  return { userId, listId, ids: rows.map((row) => row.id) };
}

/** Reads to the last page, and runs `between` after the first. */
async function readAll<Cursor>(
  read: (after: Cursor | undefined) => Promise<ServiceResult<pages.TaskPage<Cursor>>>,
  between?: () => Promise<unknown>,
): Promise<Task[][]> {
  const found: Task[][] = [];
  let after: Cursor | undefined;
  do {
    const page = await read(after);
    if (!page.ok) throw new Error(page.error);
    found.push(page.tasks);
    if (found.length === 1) await between?.();
    after = page.next ?? undefined;
  } while (after);
  return found;
}

describe("getOpenTasks", () => {
  it("gives every open task once, in order, in pages", async () => {
    const { userId, listId, ids } = await seedLongList();

    const found = await readAll<pages.OpenCursor>((after) => getOpenTasks(userId, { listId, after }));

    expect(found.map((page) => page.length)).toEqual([PAGE_SIZE, PAGE_SIZE, 50]);
    expect(found.flat().map((task) => task.id)).toEqual(ids);
    expect(found[0]?.[0]).not.toHaveProperty("notes");
  });

  it("does not skip or repeat other tasks when some are added, moved or completed between pages", async () => {
    const { userId, listId, ids } = await seedLongList();
    const [first, second, third] = ids;
    const last = ids[COUNT - 1];

    const found = await readAll<pages.OpenCursor>(
      (after) => getOpenTasks(userId, { listId, after }),
      async () => {
        await createTask(userId, { id: uuidv7(), listId, title: "New" });
        // The end of the page that was read is where the next one starts.
        await completeTask(userId, { id: ids[PAGE_SIZE - 1] });
        await moveTask(userId, { id: second, target: { place: "before", id: first } });
        await moveTask(userId, { id: third, target: { place: "end" } });
        await moveTask(userId, { id: last, target: { place: "start" } });
      },
    );

    const seen = found.flat().map((task) => task.id);
    // The third task moved down, so it comes again: the client's store shows it once (plan.md). The last moved up past
    // what was read: the client moved it itself, so it knows.
    expect(seen).toEqual([...ids.slice(0, -1), third]);
  });

  it("has no next page when the tasks just fill one", async () => {
    const { userId, listId, ids } = await seedLongList();
    await db.update(tasks).set({ completedAt: new Date() }).where(eq(tasks.userId, userId));
    await Promise.all(
      ids.slice(0, PAGE_SIZE).map((id) => db.update(tasks).set({ completedAt: null }).where(eq(tasks.id, id))),
    );

    const page = await getOpenTasks(userId, { listId });

    expect(page).toMatchObject({ ok: true, next: null });
    expect(page.ok && page.tasks).toHaveLength(PAGE_SIZE);
  });

  it("gives an empty page for an empty list, and refuses a list or cursor that is wrong", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);
    const [listId, theirs] = await Promise.all([seedList(userId), seedList(otherId)]);

    expect(await getOpenTasks(userId, { listId })).toEqual({ ok: true, tasks: [], next: null });
    expect(await getOpenTasks(userId, { listId: theirs })).toEqual(missing);
    expect(await getOpenTasks(userId, { listId: uuidv7() })).toEqual(missing);
    expect(await getOpenTasks(userId, { listId, after: { position: "a\0", id: uuidv7() } })).toEqual(invalid("after"));
  });
});

describe("getCompletedTasks", () => {
  it("gives every completed task once, the latest first, also when many were completed at the same moment", async () => {
    const start = Date.UTC(2026, 0, 1);
    // Groups of 60 share one moment, so both page ends fall inside a group.
    const { userId, listId, ids } = await seedLongList((index) => ({
      completedAt: new Date(start + Math.floor(index / 60)),
    }));

    const found = await readAll<pages.CompletedCursor>((after) =>
      // The cursor reaches the server as JSON.
      getCompletedTasks(userId, { listId, after: after && JSON.parse(JSON.stringify(after)) }),
    );

    const groups = [4, 3, 2, 1, 0].map((group) => ids.slice(group * 60, (group + 1) * 60));
    expect(found.map((page) => page.length)).toEqual([PAGE_SIZE, PAGE_SIZE, 50]);
    expect(found.flat().map((task) => task.id)).toEqual(groups.flat());
    expect(await getOpenTasks(userId, { listId })).toEqual({ ok: true, tasks: [], next: null });
  });

  it("refuses a list or cursor that is wrong", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);
    const [listId, theirs] = await Promise.all([seedList(userId), seedList(otherId)]);

    expect(await getCompletedTasks(userId, { listId: theirs })).toEqual(missing);
    for (const completedAt of ["soon", "", null, 0]) {
      expect(await getCompletedTasks(userId, { listId, after: { completedAt, id: uuidv7() } })).toEqual(invalid("after"));
    }
  });
});

describe("counts", () => {
  /** An open and a completed task, each with subtasks, and one of everything that must not count. */
  async function seedCounts() {
    const userId = await newUser();
    const [listId, emptyId, otherListId] = await Promise.all(["a0", "a1", "a2"].map((key) => seedList(userId, key)));
    if (!listId || !emptyId || !otherListId) throw new Error("expected three lists");
    const done = { completedAt: new Date() };
    const deleted = { deletedAt: new Date(), deletionId: uuidv7() };
    const { Open } = await seedTasks(userId, listId, ["Open"]);
    const { Done } = await seedTasks(userId, listId, ["Done"], done);
    await seedTasks(userId, listId, ["deleted"], deleted);
    await seedTasks(userId, listId, ["deleted, done"], { ...done, ...deleted });
    await seedTasks(userId, otherListId, ["x", "y"]);
    await seedTasks(userId, listId, ["a", "b"], { parentId: Open });
    await seedTasks(userId, listId, ["c"], { parentId: Open, ...done });
    await seedTasks(userId, listId, ["d"], { parentId: Open, ...done, ...deleted });
    return { userId, listId, emptyId, otherListId, Open, Done };
  }

  it("counts open and completed tasks of a list, without subtasks and without the trash", async () => {
    const { userId, listId, emptyId, otherListId } = await seedCounts();

    expect(await getOpenTaskCounts(userId)).toEqual({ [listId]: 1, [otherListId]: 2 });
    expect(await getCompletedTaskCount(userId, { listId })).toEqual({ ok: true, count: 1 });
    expect(await getCompletedTaskCount(userId, { listId: emptyId })).toEqual({ ok: true, count: 0 });
  });

  it("gives every task on a page its subtask progress, without the trash", async () => {
    const { userId, listId, Open, Done } = await seedCounts();

    expect(await getOpenTasks(userId, { listId })).toMatchObject({
      tasks: [{ id: Open, subtaskCount: 3, completedSubtaskCount: 1 }],
    });
    expect(await getCompletedTasks(userId, { listId })).toMatchObject({
      tasks: [{ id: Done, subtaskCount: 0, completedSubtaskCount: 0 }],
    });
  });

  it("refuses a list that is wrong", async () => {
    const [userId, otherId] = await Promise.all([newUser(), newUser()]);

    expect(await getCompletedTaskCount(userId, { listId: await seedList(otherId) })).toEqual(missing);
    expect(await getCompletedTaskCount(userId, { listId: "1" })).toEqual(invalid("listId"));
  });
});

describe("getTask", () => {
  it("gives a task with its notes and its subtasks in order, without those in the trash", async () => {
    const userId = await newUser();
    const listId = await seedList(userId);
    const { A } = await seedTasks(userId, listId, ["A"], { notes: "Some notes", priority: 2 });
    const subs = await seedTasks(userId, listId, ["a", "b", "c"], { parentId: A });
    await db.update(tasks).set({ position: "a9", completedAt: new Date() }).where(eq(tasks.id, subs.a));
    await db.update(tasks).set({ deletedAt: new Date(), deletionId: subs.b }).where(eq(tasks.id, subs.b));

    const result = await getTask(userId, { id: A });

    expect(result).toMatchObject({
      ok: true,
      task: { id: A, title: "A", notes: "Some notes", priority: 2, parentTitle: null },
    });
    expect(result.ok && result.subtasks.map((task) => task.title)).toEqual(["c", "a"]);
    expect(await getTask(userId, { id: subs.a })).toMatchObject({
      ok: true,
      task: { parentId: A, parentTitle: "A" },
      subtasks: [],
    });
    expect(await getTask(userId, { id: subs.b })).toEqual(missing);
    expect(await getTask(userId, { id: "1" })).toEqual(invalid("id"));
  });

  it("gives what a repeating task repeats by, and nothing for others", async () => {
    const { userId, id, other } = await seedRepeating({ touched: { "2027-03-08": "skipped" } });
    expect(await getTask(userId, { id })).toMatchObject({
      task: { id, occurrenceDate: "2027-03-01", repeatOf: null },
      repeat: {
        rule: "FREQ=WEEKLY;BYDAY=MO",
        occurrenceDate: "2027-03-01",
        touched: [{ originalDate: "2027-03-08", state: "skipped" }],
      },
    });
    expect(await getTask(userId, { id: other })).toMatchObject({ task: { occurrenceDate: null }, repeat: null });
  });
});

/** A case whose owner has a task with a subtask; `call` aims at the task or its list. */
function pageCase<Fn>(
  call: (fn: Fn, otherUserId: string, ids: { taskId: string; listId: string }) => Promise<unknown>,
  extra: Partial<typeof tasks.$inferInsert> = {},
) {
  let ids = { taskId: "", listId: "" };
  return {
    seed: async (userId: string) => {
      const listId = await seedList(userId);
      const { Secret } = await seedTasks(userId, listId, ["Secret"], extra);
      await seedTasks(userId, listId, ["Hidden"], { ...extra, parentId: Secret });
      ids = { taskId: Secret, listId };
      return { markers: ["Secret", "Hidden", Secret, listId] };
    },
    call: (fn: Fn, otherUserId: string) => call(fn, otherUserId, ids),
    snapshot: rowsOf,
  };
}

/** The owner has a task with a tag, and `fn` aims at the tag. */
function taggedCase<Fn extends (userId: string, input: unknown) => Promise<unknown>>(): IsolationCase<Fn> {
  let tagId = "";
  return {
    async seed(userId) {
      const listId = await seedList(userId);
      const { Secret } = await seedTasks(userId, listId, ["Secret"]);
      tagId = await seedTag(userId, "private", Secret);
      return { markers: [Secret, tagId] };
    },
    call: (fn, otherUserId) => fn(otherUserId, { tagId }),
    snapshot: async (userId) => ({ rows: await rowsOf(userId), tags: await taskTagsOf(userId) }),
  };
}

/** The owner has a repeating task with a rule of its own. */
function repeatingCase(): IsolationCase<typeof getTask> {
  let id = "";
  return {
    async seed(userId) {
      const rule = "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO";
      const seeded = await seedRepeating({ userId, rule });
      id = seeded.id;
      return { markers: [id, seeded.a, rule] };
    },
    call: (fn, otherUserId) => fn(otherUserId, { id }),
    snapshot: everythingOf,
  };
}

describeIsolation(pages, {
  getOpenTasks: pageCase((fn, userId, { listId }) => fn(userId, { listId })),
  getCompletedTasks: pageCase((fn, userId, { listId }) => fn(userId, { listId }), { completedAt: new Date() }),
  getOpenTaskCounts: pageCase((fn, userId) => fn(userId)),
  getCompletedTaskCount: pageCase((fn, userId, { listId }) => fn(userId, { listId }), { completedAt: new Date() }),
  getTask: repeatingCase(),
  getTaggedTasks: taggedCase(),
  getTaggedTaskCount: taggedCase(),
});
