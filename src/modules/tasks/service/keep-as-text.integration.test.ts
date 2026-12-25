import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { deleteTask } from "@/modules/trash/service/trash";
import { saveRepeat } from "../db/repeat-queries";
import { deleteUndo, saveUndo } from "../db/schedule-queries";
import { NO_DATES } from "../domain/schedule";
import { startRepeat } from "./repeats";
import { removeDates, setDates, undoDates } from "./schedule";
import { completeTask, createTask, editTask, moveTaskToList } from "./tasks";
import { db, deleteUsers, everythingOf, invalid, missing, newUser, repeatsOf, rowsOf, seedList, undosOf } from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

vi.mock("../db/schedule-queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("../db/schedule-queries")>();
  return { ...original, deleteUndo: vi.fn(original.deleteUndo), saveUndo: vi.fn(original.saveUndo) };
});

vi.mock("../db/repeat-queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("../db/repeat-queries")>();
  return { ...original, saveRepeat: vi.fn(original.saveRepeat) };
});

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

const outOfDate = { ok: false, error: "out_of_date" };
const TYPED = "Send report friday";

/** What the browser sends for "Send report friday". */
async function newTask() {
  const userId = await newUser();
  const listId = await seedList(userId);
  const id = uuidv7();
  const changeId = uuidv7();
  const input = { id, listId, title: "Send report", dueDate: "2027-03-05", typed: { changeId, title: TYPED } };
  return { userId, listId, id, changeId, input };
}

async function addedTask() {
  const task = await newTask();
  expect(await createTask(task.userId, task.input)).toMatchObject({
    ok: true,
    task: { title: "Send report", dueDate: "2027-03-05" },
  });
  return task;
}

const taskOf = async (userId: string) => (await rowsOf(userId))[0];

describe("“Keep as text” for a new task with a typed date", () => {
  it("puts back the title as typed and removes the date, once", async () => {
    const { userId, id, changeId } = await addedTask();
    const before = await taskOf(userId);

    expect(await undoDates(userId, { id, changeId })).toEqual({ ok: true, dates: NO_DATES });

    const search = expect.stringContaining("friday");
    expect(await rowsOf(userId)).toEqual([{ ...before, title: TYPED, dueDate: null, search, updatedAt: expect.any(Date) }]);
    expect(await undosOf(userId)).toEqual([]);
    expect(await undoDates(userId, { id, changeId })).toEqual(outOfDate);
  });

  it("removes a typed repeat with its date", async () => {
    const { userId, id, changeId, input } = await newTask();
    const typed = { changeId, title: "Send report every friday" };
    const rule = "FREQ=WEEKLY;BYDAY=FR";
    const added = { ok: true, task: { title: "Send report", dueDate: "2027-03-05", occurrenceDate: "2027-03-05" } };
    expect(await createTask(userId, { ...input, typed, rule })).toMatchObject(added);
    // As when the answer was lost.
    expect(await createTask(userId, { ...input, typed, rule })).toMatchObject(added);
    expect(await repeatsOf(userId)).toMatchObject([{ rule, startsOn: "2027-03-05" }]);

    expect(await undoDates(userId, { id, changeId })).toEqual({ ok: true, dates: NO_DATES });

    expect(await rowsOf(userId)).toMatchObject([{ title: "Send report every friday", dueDate: null, occurrenceDate: null }]);
    expect(await repeatsOf(userId)).toEqual([]);
    expect(await undoDates(userId, { id, changeId })).toEqual(outOfDate);
  });

  it("moves the first date to one that fits the rule, and refuses a rule without a date", async () => {
    const { userId, input } = await newTask();
    expect(await createTask(userId, { ...input, dueDate: null, rule: "FREQ=DAILY" })).toEqual(invalid("dueDate"));
    expect(await createTask(userId, { ...input, rule: "FREQ=DAILY;UNTIL=20270304" })).toEqual(invalid("rule"));
    expect(await createTask(userId, { ...input, rule: "FREQ=HOURLY" })).toEqual(invalid("rule"));
    expect(await rowsOf(userId)).toEqual([]);

    expect(await createTask(userId, { ...input, rule: "FREQ=WEEKLY;BYDAY=MO" })).toMatchObject({ ok: true, task: { dueDate: "2027-03-08" } });
  });

  it("adds no task when its repeat cannot be saved", async () => {
    const { userId, input } = await newTask();
    vi.mocked(saveRepeat).mockRejectedValueOnce(new Error("no connection"));
    await expect(createTask(userId, { ...input, rule: "FREQ=DAILY" })).rejects.toThrow("no connection");
    expect(await rowsOf(userId)).toEqual([]);
  });

  it("still works after the same request to add arrived twice", async () => {
    const { userId, id, changeId, input } = await addedTask();
    const before = await everythingOf(userId);

    expect(await createTask(userId, input)).toMatchObject({ ok: true, task: { title: "Send report" } });
    expect(await everythingOf(userId)).toEqual(before);
    expect(await undoDates(userId, { id, changeId })).toMatchObject({ ok: true });

    // An answer that was lost: the request comes once more, and does not bring the date back.
    expect(await createTask(userId, input)).toMatchObject({ ok: true, task: { title: TYPED, dueDate: null } });
    expect(await undosOf(userId)).toEqual([]);
  });

  it("does not mind changes that are not about the title or the date", async () => {
    const { userId, id, changeId } = await addedTask();
    await editTask(userId, { id, priority: 3, notes: "Notes" });
    await completeTask(userId, { id });

    expect(await undoDates(userId, { id, changeId })).toMatchObject({ ok: true });
    expect(await taskOf(userId)).toMatchObject({ title: TYPED, dueDate: null, priority: 3, notes: "Notes" });
  });

  it.each<[string, (task: Awaited<ReturnType<typeof newTask>>) => Promise<unknown>]>([
    ["another title", ({ userId, id }) => editTask(userId, { id, title: "Send it" })],
    ["another date", ({ userId, id }) => setDates(userId, { id, dueDate: "2027-04-01" })],
    ["the same date again", ({ userId, id }) => setDates(userId, { id, dueDate: "2027-03-05" })],
    ["no date", ({ userId, id }) => removeDates(userId, { id, changeId: uuidv7() })],
    ["a repeat", ({ userId, id }) => startRepeat(userId, { id, rule: "FREQ=WEEKLY;BYDAY=FR" })],
    ["another list", async ({ userId, id }) => moveTaskToList(userId, { id, listId: await seedList(userId, "a1") })],
    ["the trash", ({ userId, id }) => deleteTask(userId, { id })],
  ])("is out of date after %s, and changes nothing", async (_what, change) => {
    const task = await addedTask();
    expect(await change(task)).toMatchObject({ ok: true });
    const before = await everythingOf(task.userId);

    expect(await undoDates(task.userId, { id: task.id, changeId: task.changeId })).toEqual(outOfDate);

    expect(await everythingOf(task.userId)).toEqual(before);
  });

  it("never replaces a title that is changed at the same moment", async () => {
    const { userId, id, changeId } = await addedTask();

    const [kept, edited] = await Promise.all([
      undoDates(userId, { id, changeId }),
      editTask(userId, { id, title: "Newer" }),
    ]);

    expect(edited).toEqual({ ok: true });
    expect(await taskOf(userId)).toMatchObject({ title: "Newer", dueDate: kept.ok ? null : "2027-03-05" });
  });

  it("changes both or neither when it fails halfway", async () => {
    const { userId, id, changeId } = await addedTask();
    const before = await everythingOf(userId);

    vi.mocked(deleteUndo).mockRejectedValueOnce(new Error("halfway"));
    await expect(undoDates(userId, { id, changeId })).rejects.toThrow("halfway");

    expect(await everythingOf(userId)).toEqual(before);
  });

  it("adds no task when the snapshot cannot be saved", async () => {
    const { userId, input } = await newTask();
    vi.mocked(saveUndo).mockRejectedValueOnce(new Error("halfway"));
    await expect(createTask(userId, input)).rejects.toThrow("halfway");
    expect(await rowsOf(userId)).toEqual([]);
  });

  it("refuses a typed title that no task can have", async () => {
    const { userId, input } = await newTask();
    for (const title of [" ", "x".repeat(501)]) {
      expect(await createTask(userId, { ...input, typed: { ...input.typed, title } })).toEqual(invalid("typed"));
    }
    expect(await rowsOf(userId)).toEqual([]);
  });

  it("is not possible for another user, whose request with the same id changes nothing either", async () => {
    const [mine, theirs] = await Promise.all([newTask(), addedTask()]);
    const before = await everythingOf(theirs.userId);
    const { id, changeId, input } = theirs;

    expect(await undoDates(mine.userId, { id, changeId })).toEqual(missing);
    expect(await createTask(mine.userId, { ...input, listId: mine.listId })).toEqual(missing);

    expect(await everythingOf(theirs.userId)).toEqual(before);
    expect(await everythingOf(mine.userId)).toMatchObject({ tasks: [], undos: [] });
  });
});
