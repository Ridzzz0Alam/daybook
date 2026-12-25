import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { tasks } from "@/modules/tasks/db/schema";
import { NO_DATES } from "@/modules/tasks/domain/schedule";
import { createTask } from "@/modules/tasks/service/tasks";
import { db, deleteUsers, rowsOf, seedTasks } from "@/modules/tasks/service/test-data";
import { pictureOf, run, runAll, seedWork, START, type Step } from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

// Every test has a user of its own, so they can run at the same time.
describe.concurrent("deleting, restoring and deleting for good", () => {
  it.each<{ what: string; steps: Step[]; expected: string }>([
    { what: "a task goes with its subtasks", steps: [["delete", "A"]], expected: "Inbox: I | Work: -A(-s -t) B C" },
    { what: "a task comes back with its subtasks", steps: [["delete", "A"], ["restore", "A"]], expected: START },
    { what: "a subtask goes alone", steps: [["delete", "s"]], expected: "Inbox: I | Work: A(-s t) B C" },
    { what: "a subtask comes back to its place", steps: [["delete", "s"], ["restore", "s"]], expected: START },
    {
      what: "a subtask deleted before its task stays in the trash",
      steps: [["delete", "s"], ["delete", "A"], ["restore", "A"]],
      expected: "Inbox: I | Work: A(-s t) B C",
    },
    {
      what: "a subtask whose task is in the trash becomes a task at the top",
      steps: [["delete", "s"], ["delete", "A"], ["restore", "s"]],
      expected: "Inbox: I | Work: s -A(-t) B C",
    },
    {
      what: "that subtask stays a task when its old task comes back",
      steps: [["delete", "s"], ["delete", "A"], ["restore", "s"], ["restore", "A"]],
      expected: "Inbox: I | Work: s A(t) B C",
    },
    {
      what: "a list goes with its tasks",
      steps: [["delete", "Work"]],
      expected: "Inbox: I | -Work: -A(-s -t) -B -C",
    },
    { what: "a list comes back with its tasks", steps: [["delete", "Work"], ["restore", "Work"]], expected: START },
    {
      what: "a list does not bring back what was deleted before it",
      steps: [["delete", "B"], ["delete", "s"], ["delete", "Work"], ["restore", "Work"]],
      expected: "Inbox: I | Work: A(-s t) -B C",
    },
    {
      what: "a task whose list is in the trash goes to the top of the Inbox, with its subtasks",
      steps: [["delete", "s"], ["delete", "A"], ["delete", "Work"], ["restore", "A"]],
      expected: "Inbox: A(-s t) I | -Work: -B -C",
    },
    {
      what: "a subtask whose list is in the trash goes to the top of the Inbox as a task",
      steps: [["delete", "s"], ["delete", "Work"], ["restore", "s"]],
      expected: "Inbox: s I | -Work: -A(-t) -B -C",
    },
    {
      what: "a task deleted for good takes its subtasks",
      steps: [["delete", "A"], ["delete for good", "A"]],
      expected: "Inbox: I | Work: B C",
    },
    {
      what: "a subtask deleted before it stays in the trash, as a task",
      steps: [["delete", "s"], ["delete", "A"], ["delete for good", "A"]],
      expected: "Inbox: I | Work: -s B C",
    },
    {
      what: "that subtask can be restored",
      steps: [["delete", "s"], ["delete", "A"], ["delete for good", "A"], ["restore", "s"]],
      expected: "Inbox: I | Work: s B C",
    },
    {
      what: "a list deleted for good takes its tasks",
      steps: [["delete", "Work"], ["delete for good", "Work"]],
      expected: "Inbox: I",
    },
    {
      what: "a task, one in a column and a subtask deleted before their list stay in the trash, in the Inbox",
      steps: [["delete", "s"], ["delete", "B"], ["delete", "C"], ["delete", "Work"], ["delete for good", "Work"]],
      expected: "Inbox: -s -B -C I",
    },
    {
      what: "they can all be restored",
      steps: [
        ["delete", "s"],
        ["delete", "B"],
        ["delete", "C"],
        ["delete", "Work"],
        ["delete for good", "Work"],
        ["restore", "C"],
        ["restore", "B"],
        ["restore", "s"],
      ],
      expected: "Inbox: s B C I",
    },
    {
      what: "a task deleted before its list keeps its subtasks, also one deleted before it",
      steps: [["delete", "s"], ["delete", "A"], ["delete", "Work"], ["delete for good", "Work"]],
      expected: "Inbox: -A(-s -t) I",
    },
  ])("$what", async ({ steps, expected }) => {
    const work = await seedWork();
    expect(await pictureOf(work.userId)).toBe(START);

    await runAll(work, steps);

    expect(await pictureOf(work.userId)).toBe(expected);
  });

  it("restores a task exactly as it was, column and completed date included", async () => {
    const work = await seedWork();
    await db.update(tasks).set({ completedAt: new Date() }).where(eq(tasks.id, work.ids.B));
    const before = await rowsOf(work.userId);

    await runAll(work, [["delete", "B"], ["restore", "B"], ["delete", "Work"], ["restore", "Work"]]);

    const withoutUpdated = (rows: typeof before) => rows.map((row) => ({ ...row, updatedAt: null }));
    expect(withoutUpdated(await rowsOf(work.userId))).toEqual(withoutUpdated(before));
  });

  it("answers with the restored task as a list shows it", async () => {
    const work = await seedWork();
    await runAll(work, [["delete", "s"], ["delete", "A"], ["delete", "Work"]]);

    expect(await run(work, ["restore", "A"])).toEqual({
      ok: true,
      task: {
        id: work.ids.A,
        listId: work.inboxId,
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
        subtaskCount: 1,
        completedSubtaskCount: 0,
      },
    });
  });

  it("gives every task its own place, also many that lose their list at once", async () => {
    const work = await seedWork();
    const titles = Array.from({ length: 30 }, (_, index) => `${index},`);
    await seedTasks(work.userId, work.workId, titles);
    await db.update(tasks).set({ deletedAt: new Date(), deletionId: tasks.id }).where(eq(tasks.listId, work.workId));
    await runAll(work, [["delete", "Work"], ["delete for good", "Work"]]);

    const rows = (await rowsOf(work.userId)).filter((row) => row.parentId === null);
    expect(rows).toHaveLength(34);
    expect(new Set(rows.map((row) => row.position)).size).toBe(34);
  });

  it("does not take the place of a task in the trash", async () => {
    const work = await seedWork();
    await runAll(work, [["delete", "A"]]);
    await createTask(work.userId, { id: uuidv7(), listId: work.workId, title: "N" });
    await runAll(work, [["restore", "A"]]);
    expect(await pictureOf(work.userId)).toBe("Inbox: I | Work: N A(s t) B C");
  });
});
