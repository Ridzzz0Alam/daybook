import { setTimeout as sleep } from "node:timers/promises";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { lists } from "@/modules/lists/db/schema";
import { deleteTrashedList, lockLists } from "@/modules/lists/service/in-transaction";
import { deleteFolder } from "@/modules/lists/service/folders";
import { updateSubtasksList } from "@/modules/tasks/db/queries";
import { tasks } from "@/modules/tasks/db/schema";
import { moveListTasksToTrash, restoreListTasks } from "@/modules/tasks/service/in-transaction";
import { completeTask, createSubtask } from "@/modules/tasks/service/tasks";
import { db, deleteUsers, invalid, missing, newUser, rowsOf, seedTasks } from "@/modules/tasks/service/test-data";
import { describeIsolation } from "@/test/tenancy";
import { listRowsOf, type Name, pictureOf, run, runAll, seedNamedList, seedWork, START, type Step } from "./test-data";
import * as trash from "./trash";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

vi.mock("@/modules/tasks/db/queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/modules/tasks/db/queries")>();
  return { ...original, updateSubtasksList: vi.fn(original.updateSubtasksList) };
});

vi.mock("@/modules/tasks/service/in-transaction", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/modules/tasks/service/in-transaction")>();
  return {
    ...original,
    moveListTasksToTrash: vi.fn(original.moveListTasksToTrash),
    restoreListTasks: vi.fn(original.restoreListTasks),
  };
});

vi.mock("@/modules/lists/service/in-transaction", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/modules/lists/service/in-transaction")>();
  return { ...original, deleteTrashedList: vi.fn(original.deleteTrashedList) };
});

const { deleteList, deleteListForGood, deleteTask, deleteTaskForGood, emptyTrash, restoreList, restoreTask } = trash;

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

describe("trying again after a lost answer", () => {
  it.each<Step>([["delete", "A"], ["delete", "Work"]])("%s %s twice works, and changes nothing", async (...step) => {
    const work = await seedWork();
    await runAll(work, [step]);
    const before = [await rowsOf(work.userId), await listRowsOf(work.userId)];
    await runAll(work, [step]);
    expect([await rowsOf(work.userId), await listRowsOf(work.userId)]).toEqual(before);
  });

  it.each<Name>(["A", "Work"])("restoring %s twice works", async (name) => {
    const work = await seedWork();
    await runAll(work, [["delete", name], ["restore", name], ["restore", name]]);
    expect(await pictureOf(work.userId)).toBe(START);
  });
});

describe("what is refused", () => {
  it("answers not_found for the Inbox, and for what is not in the trash by itself", async () => {
    const work = await seedWork();
    expect(await deleteList(work.userId, { id: work.inboxId })).toEqual(missing);
    expect(await run(work, ["delete for good", "A"])).toEqual(missing);
    expect(await run(work, ["delete for good", "Work"])).toEqual(missing);
    expect(await pictureOf(work.userId)).toBe(START);

    await runAll(work, [["delete", "Work"]]);
    for (const what of ["delete", "restore", "delete for good"] as const) {
      expect(await run(work, [what, "A"])).toEqual(missing);
      expect(await run(work, [what, "s"])).toEqual(missing);
    }
    expect(await pictureOf(work.userId)).toBe("Inbox: I | -Work: -A(-s -t) -B -C");
  });

  it("answers not_found for an unknown id, and invalid for something that is no id", async () => {
    const userId = await newUser();
    for (const change of [deleteList, deleteListForGood, deleteTask, deleteTaskForGood, restoreList, restoreTask]) {
      expect(await change(userId, { id: uuidv7() })).toEqual(missing);
      expect(await change(userId, { id: "x" })).toEqual(invalid("id"));
    }
  });
});

describe("emptyTrash", () => {
  it("deletes everything in the trash and nothing else", async () => {
    const work = await seedWork();
    const oldId = await seedNamedList(work.userId, "Old", "a2");
    await seedTasks(work.userId, oldId, ["O"]);
    await deleteList(work.userId, { id: oldId });
    await runAll(work, [["delete", "s"], ["delete", "B"]]);

    expect(await emptyTrash(work.userId)).toEqual({ ok: true });
    expect(await pictureOf(work.userId)).toBe("Inbox: I | Work: A(t) C");
    expect(await emptyTrash(work.userId)).toEqual({ ok: true });
  });
});

describe("a failure halfway changes nothing", () => {
  const halfway = new Error("halfway");
  it.each<{ step: Step; before: Step[]; fail: () => void }>([
    {
      step: ["delete", "Work"],
      before: [],
      fail: () => void vi.mocked(moveListTasksToTrash).mockRejectedValueOnce(halfway),
    },
    {
      step: ["restore", "Work"],
      before: [["delete", "Work"]],
      fail: () => void vi.mocked(restoreListTasks).mockRejectedValueOnce(halfway),
    },
    {
      step: ["restore", "A"],
      before: [["delete", "A"], ["delete", "Work"]],
      fail: () => void vi.mocked(updateSubtasksList).mockRejectedValueOnce(halfway),
    },
    {
      step: ["delete for good", "Work"],
      before: [["delete", "s"], ["delete", "B"], ["delete", "Work"]],
      fail: () => void vi.mocked(deleteTrashedList).mockRejectedValueOnce(halfway),
    },
  ])("$step", async ({ step, before, fail }) => {
    const work = await seedWork();
    await runAll(work, before);
    const rows = [await rowsOf(work.userId), await listRowsOf(work.userId)];
    fail();

    await expect(run(work, step)).rejects.toThrow("halfway");

    expect([await rowsOf(work.userId), await listRowsOf(work.userId)]).toEqual(rows);
  });
});

describe("changes at the same time", () => {
  it("does not leave a new subtask behind in a list that is being deleted", async () => {
    const work = await seedWork();
    let adding: ReturnType<typeof createSubtask> | undefined;
    let deleting: ReturnType<typeof deleteList> | undefined;
    await db.transaction(async (tx) => {
      await lockLists(tx, work.userId, [work.workId]);
      deleting = deleteList(work.userId, { id: work.workId });
      await sleep(500);
      adding = createSubtask(work.userId, { id: uuidv7(), parentId: work.ids.A, title: "u" });
      await sleep(500);
    });
    expect(await deleting).toEqual({ ok: true });
    expect(await adding).toEqual(missing);
    expect(await pictureOf(work.userId)).toBe("Inbox: I | -Work: -A(-s -t) -B -C");
  });

  it("follows a task that moves to another list while it waits", async () => {
    const work = await seedWork();
    let deleting: ReturnType<typeof deleteTask> | undefined;
    await db.transaction(async (tx) => {
      await lockLists(tx, work.userId, [work.workId, work.inboxId]);
      deleting = deleteTask(work.userId, { id: work.ids.C });
      await sleep(500);
      await tx.update(tasks).set({ listId: work.inboxId }).where(eq(tasks.id, work.ids.C));
    });
    expect(await deleting).toEqual({ ok: true });
    expect(await pictureOf(work.userId)).toBe("Inbox: I -C | Work: A(s t) B");
  });

  it("does not deadlock: completing against deleting a list, emptying against deleting a folder", async () => {
    const work = await seedWork();
    const folderId = uuidv7();
    await db.execute(
      // Through SQL, because folders belong to another module and need no helper here otherwise.
      `insert into folders (id, user_id, name, position) values ('${folderId}', '${work.userId}', 'F', 'a0')`,
    );
    await db.update(lists).set({ folderId }).where(eq(lists.id, work.workId));

    const results = await Promise.all([
      completeTask(work.userId, { id: work.ids.A }),
      deleteList(work.userId, { id: work.workId }),
      deleteFolder(work.userId, { id: folderId }),
      emptyTrash(work.userId),
    ]);

    // Completing answers `not_found` when the list went first. A deadlock would have thrown.
    expect(results.slice(1)).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
  });
});

/** The owner has a task and a list, in the trash or not. The other user aims at one of them. */
function idCase<Fn>(kind: "task" | "list", isDeleted: boolean, call: (fn: Fn, userId: string, id: string) => Promise<unknown>) {
  const id = uuidv7();
  const marker = `Secret ${id}`;
  return {
    seed: async (userId: string) => {
      const deletion = isDeleted ? { deletedAt: new Date(), deletionId: id } : {};
      const listId = kind === "list" ? id : await seedNamedList(userId, "Home", "a1");
      if (kind === "list") await db.insert(lists).values({ id, userId, name: marker, position: "a1", ...deletion });
      const taskId = kind === "task" ? id : uuidv7();
      await db.insert(tasks).values({ id: taskId, userId, listId, title: marker, position: "a0", ...deletion });
      return { markers: [id, marker] };
    },
    call: (fn: Fn, otherUserId: string) => call(fn, otherUserId, id),
    snapshot: async (userId: string) => [await rowsOf(userId), await listRowsOf(userId)],
  };
}

async function refuses(fn: (userId: string, input: unknown) => Promise<unknown>, userId: string, id: string) {
  expect(await fn(userId, { id })).toEqual(missing);
}

describeIsolation(trash, {
  deleteTask: idCase("task", false, refuses),
  deleteList: idCase("list", false, refuses),
  restoreTask: idCase("task", true, refuses),
  restoreList: idCase("list", true, refuses),
  deleteTaskForGood: idCase("task", true, refuses),
  deleteListForGood: idCase("list", true, refuses),
  emptyTrash: idCase("list", true, (fn, userId) => fn(userId)),
});
