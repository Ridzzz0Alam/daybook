import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { lists } from "@/modules/lists/db/schema";
import { describeIsolation } from "@/test/tenancy";
import { tasks } from "../db/schema";
import { NO_DATES } from "../domain/schedule";
import * as tasksService from "./tasks";
import { db, deleteUsers, invalid, missing, newUser, orderOf, rowsOf, seedList, seedTasks } from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

const { completeTask, createSubtask, createTask, editTask, reopenTask } = tasksService;

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

async function seedUser() {
  const userId = await newUser();
  return { userId, listId: await seedList(userId) };
}

/** Which of the user's tasks are completed, by title. */
const completedOf = async (userId: string) =>
  (await rowsOf(userId)).filter((row) => row.completedAt).map((row) => row.title);

describe("createTask", () => {
  it("adds each task at the top, trimmed, open and without a priority", async () => {
    const { userId, listId } = await seedUser();
    const id = uuidv7();

    const result = await createTask(userId, { id, listId, title: "  A " });
    await createTask(userId, { id: uuidv7(), listId, title: "B" });

    expect(result).toEqual({
      ok: true,
      task: {
        id,
        listId,
        parentId: null,
        columnId: null,
        title: "A",
        priority: 0,
        position: expect.any(String),
        completedAt: null,
        ...NO_DATES,
        occurrenceDate: null,
        repeatOf: null,
        tagIds: [],
      },
    });
    expect(await orderOf(userId)).toBe("BA");
  });

  it("adds one task when the same request arrives twice, and gives tasks added at once different places", async () => {
    const { userId, listId } = await seedUser();
    const input = { id: uuidv7(), listId, title: "A" };

    const results = await Promise.all([
      createTask(userId, input),
      createTask(userId, input),
      createTask(userId, { id: uuidv7(), listId, title: "B" }),
    ]);

    expect(results[0]).toMatchObject({ ok: true, task: { id: input.id } });
    expect(results[1]).toEqual(results[0]);
    const rows = await rowsOf(userId);
    expect(rows.map((row) => row.title).sort()).toEqual(["A", "B"]);
    expect(new Set(rows.map((row) => row.position)).size).toBe(2);
  });

  it("rejects invalid input and stores nothing", async () => {
    const { userId, listId } = await seedUser();
    const valid = { id: uuidv7(), listId, title: "A" };

    expect(await createTask(userId, { ...valid, title: "  " })).toEqual(invalid("title"));
    expect(await createTask(userId, { ...valid, title: "x".repeat(501), id: "1" })).toEqual(invalid("id", "title"));
    expect(await rowsOf(userId)).toEqual([]);
  });

  it("refuses a list that is unknown, in the trash or another user's, and another user's task id", async () => {
    const [mine, theirs] = await Promise.all([seedUser(), seedUser()]);
    const { Theirs } = await seedTasks(theirs.userId, theirs.listId, ["Theirs"]);
    const trashed = await seedList(mine.userId, "a1");
    await db.update(lists).set({ deletedAt: new Date(), deletionId: trashed }).where(eq(lists.id, trashed));
    const valid = { id: uuidv7(), listId: mine.listId, title: "A" };

    for (const listId of [uuidv7(), trashed, theirs.listId]) {
      expect(await createTask(mine.userId, { ...valid, listId })).toEqual(missing);
    }
    expect(await createTask(mine.userId, { ...valid, id: Theirs })).toEqual(missing);
    expect(await rowsOf(mine.userId)).toEqual([]);
  });
});

describe("createSubtask", () => {
  it("adds subtasks at the end of their parent, in its list", async () => {
    const { userId, listId } = await seedUser();
    const { Parent } = await seedTasks(userId, listId, ["Parent"]);

    for (const title of ["a", "b"]) {
      expect(await createSubtask(userId, { id: uuidv7(), parentId: Parent, title })).toMatchObject({
        ok: true,
        task: { listId, parentId: Parent, title },
      });
    }

    const [a, b] = (await rowsOf(userId)).filter((row) => row.parentId);
    expect((a?.position ?? "") < (b?.position ?? "")).toBe(true);
  });

  it("refuses a subtask, a deleted task, and an unknown or another user's task as the parent", async () => {
    const [mine, theirs] = await Promise.all([seedUser(), seedUser()]);
    const { Parent, Gone } = await seedTasks(mine.userId, mine.listId, ["Parent", "Gone"]);
    const { sub } = await seedTasks(mine.userId, mine.listId, ["sub"], { parentId: Parent });
    const { Theirs } = await seedTasks(theirs.userId, theirs.listId, ["Theirs"]);
    await db.update(tasks).set({ deletedAt: new Date(), deletionId: Gone }).where(eq(tasks.id, Gone));

    for (const parentId of [sub, Gone, uuidv7(), Theirs]) {
      expect(await createSubtask(mine.userId, { id: uuidv7(), parentId, title: "x" })).toEqual(missing);
    }
    expect(await createSubtask(mine.userId, { id: uuidv7(), parentId: Parent, title: "" })).toEqual(invalid("title"));
    expect(await rowsOf(mine.userId)).toHaveLength(3);
  });
});

describe("editTask", () => {
  it("changes only what is given, for tasks and subtasks", async () => {
    const { userId, listId } = await seedUser();
    const { A } = await seedTasks(userId, listId, ["A"], { notes: "old" });
    const { sub } = await seedTasks(userId, listId, ["sub"], { parentId: A });

    expect(await editTask(userId, { id: A, title: " New " })).toEqual({ ok: true });
    expect(await editTask(userId, { id: A, priority: 3 })).toEqual({ ok: true });
    expect(await editTask(userId, { id: sub, notes: " a\nb ", priority: 0 })).toEqual({ ok: true });

    expect(await rowsOf(userId)).toMatchObject([
      { title: "New", notes: "old", priority: 3 },
      { title: "sub", notes: " a\nb ", priority: 0 },
    ]);
    expect(await editTask(userId, { id: A, notes: "" })).toEqual({ ok: true });
    expect((await rowsOf(userId))[0]?.notes).toBe("");
  });

  it("refuses invalid values, nothing to change, and a task that is not there", async () => {
    const { userId, listId } = await seedUser();
    const { A } = await seedTasks(userId, listId, ["A"], { deletedAt: new Date(), deletionId: uuidv7() });
    const before = await rowsOf(userId);

    expect(await editTask(userId, { id: A, title: "ok", notes: "x".repeat(20_001), priority: 4 })).toEqual(
      invalid("notes", "priority"),
    );
    expect(await editTask(userId, { id: A })).toEqual(invalid("input"));
    expect(await editTask(userId, { id: A, title: "In the trash" })).toEqual(missing);
    expect(await editTask(userId, { id: uuidv7(), title: "Unknown" })).toEqual(missing);
    expect(await rowsOf(userId)).toEqual(before);
  });
});

describe("completeTask and reopenTask", () => {
  async function seedFamily() {
    const { userId, listId } = await seedUser();
    const ids = await seedTasks(userId, listId, ["Parent", "Other"]);
    const subs = await seedTasks(userId, listId, ["a", "b"], { parentId: ids.Parent });
    return { userId, ids: { ...ids, ...subs } };
  }

  it("completes open subtasks with their task, and keeps the time of those already completed", async () => {
    const { userId, ids } = await seedFamily();
    const earlier = new Date("2026-01-01T00:00:00Z");
    await db.update(tasks).set({ completedAt: earlier }).where(eq(tasks.id, ids.a));

    expect(await completeTask(userId, { id: ids.Parent })).toEqual({ ok: true });

    expect(await completedOf(userId)).toEqual(["Parent", "a", "b"]);
    expect((await rowsOf(userId)).find((row) => row.id === ids.a)?.completedAt).toEqual(earlier);
  });

  it("does not reopen subtasks with their task, and gives the task its old place", async () => {
    const { userId, ids } = await seedFamily();
    const before = await orderOf(userId);
    await completeTask(userId, { id: ids.Parent });

    expect(await reopenTask(userId, { id: ids.Parent })).toEqual({ ok: true });

    expect(await completedOf(userId)).toEqual(["a", "b"]);
    expect(await orderOf(userId)).toBe(before);
  });

  it("leaves a task open when all its subtasks are completed", async () => {
    const { userId, ids } = await seedFamily();
    await Promise.all([ids.a, ids.b].map((id) => completeTask(userId, { id })));

    expect(await completedOf(userId)).toEqual(["a", "b"]);
  });

  it("changes nothing when a request arrives again", async () => {
    const { userId, ids } = await seedFamily();
    await completeTask(userId, { id: ids.Parent });
    await reopenTask(userId, { id: ids.a });
    const before = await rowsOf(userId);

    // A late repeat must not complete the subtask that was reopened since.
    expect(await completeTask(userId, { id: ids.Parent })).toEqual({ ok: true });
    expect(await rowsOf(userId)).toEqual(before);
    expect(await reopenTask(userId, { id: ids.a })).toEqual({ ok: true });
  });

  it("answers an id that does not exist, or is not an id", async () => {
    const userId = await newUser();
    for (const change of [completeTask, reopenTask]) {
      expect(await change(userId, { id: uuidv7() })).toEqual(missing);
      expect(await change(userId, { id: "1" })).toEqual(invalid("id"));
    }
  });
});

/** A case whose owner has one completed task. `call` aims at it, with a list of the other user to put it in. */
function taskCase<Fn>(call: (fn: Fn, otherUserId: string, ids: { taskId: string; listId: string }) => Promise<unknown>) {
  const secret = `Secret ${uuidv7()}`;
  let taskId = "";
  return {
    seed: async (userId: string) => {
      const ids = await seedTasks(userId, await seedList(userId), [secret], { completedAt: new Date() });
      taskId = ids[secret] ?? "";
      return { markers: [secret] };
    },
    call: async (fn: Fn, otherUserId: string) => call(fn, otherUserId, { taskId, listId: await seedList(otherUserId) }),
    snapshot: rowsOf,
  };
}

describeIsolation(tasksService, {
  createTask: taskCase((fn, userId, { taskId, listId }) => fn(userId, { id: taskId, listId, title: "Mine" })),
  createSubtask: taskCase((fn, userId, { taskId }) => fn(userId, { id: uuidv7(), parentId: taskId, title: "Mine" })),
  editTask: taskCase((fn, userId, { taskId }) => fn(userId, { id: taskId, title: "Mine" })),
  completeTask: taskCase((fn, userId, { taskId }) => fn(userId, { id: taskId })),
  reopenTask: taskCase((fn, userId, { taskId }) => fn(userId, { id: taskId })),
  moveTask: taskCase((fn, userId, { taskId }) => fn(userId, { id: taskId, target: { place: "end" } })),
  moveTaskToList: taskCase((fn, userId, { taskId, listId }) => fn(userId, { id: taskId, listId })),
});
