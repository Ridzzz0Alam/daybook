import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { deleteTask } from "@/modules/trash/service/trash";
import { findRepeat } from "../db/repeat-queries";
import { currentOf, seriesOf } from "../domain/repeats";
import { changeLaterOccurrences, moveOccurrence } from "./change-repeats";
import { completeOccurrence, skipOccurrence } from "./repeats";
import { getTaggedTasks } from "./task-pages";
import {
  db,
  deleteUsers,
  everythingOf,
  invalid,
  missing,
  occurrencesOf,
  repeatsOf,
  rowsOf,
  seedRepeating,
  seedTasks,
  taskTagsOf,
} from "./test-data";

// The isolation cases, and what is refused for every function, are in `change-repeats.integration.test.ts`.

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

const outOfDate = { ok: false, error: "out_of_date" };
const FIRST = "2027-03-01";

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
  // Only the date: the connection to the database needs real timers.
  vi.useFakeTimers({ now: new Date("2027-03-01T12:00:00Z"), toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(deleteUsers);

const rowOf = async (userId: string, id: string) => (await rowsOf(userId)).find((row) => row.id === id);
const subtasksOf = async (userId: string, id: string) =>
  (await rowsOf(userId)).filter((row) => row.parentId === id).sort((a, b) => (a.position < b.position ? -1 : 1));

describe("changeLaterOccurrences", () => {
  it("starts the rule again for the task itself, from its current occurrence", async () => {
    const seeded = await seedRepeating({
      rule: "FREQ=WEEKLY;COUNT=5",
      touched: { "2027-03-15": { dueDate: "2027-03-17" }, "2027-03-22": "completed" },
    });
    const { userId, id, a, tickedAt } = seeded;
    const dueAt = new Date("2027-03-01T08:00:00Z");
    const input = { id, occurrenceDate: FIRST, dueAt, timeZone: "Europe/Budapest" };

    const result = await changeLaterOccurrences(userId, input);

    expect(result).toMatchObject({ ok: true, task: { id, dueAt }, newTask: null });
    expect(await repeatsOf(userId)).toMatchObject([
      { rule: "FREQ=WEEKLY;COUNT=5", startsOn: FIRST, repeatsFrom: FIRST, clockTime: "09:00:00", timeZone: "Europe/Budapest" },
    ]);
    expect(await occurrencesOf(userId)).toMatchObject([{ originalDate: "2027-03-22", state: "completed" }]);
    expect((await rowOf(userId, a))?.completedAt).toEqual(tickedAt);
    const before = await everythingOf(userId);
    expect(await changeLaterOccurrences(userId, input)).toEqual(result);
    expect(await everythingOf(userId)).toEqual(before);
  });

  it("does not bring back a completed one that has no row any more", async () => {
    const { userId, id } = await seedRepeating({ rule: "FREQ=DAILY" });
    for (const occurrenceDate of [FIRST, "2027-03-02", "2027-03-03"]) {
      await completeOccurrence(userId, { id, occurrenceDate, changeId: uuidv7() });
    }

    const result = await changeLaterOccurrences(userId, { id, occurrenceDate: "2027-03-04", dueDate: "2027-03-02" });

    expect(result).toMatchObject({ ok: true, task: { dueDate: "2027-03-04" } });
    expect(await repeatsOf(userId)).toMatchObject([{ startsOn: "2027-03-02" }]);
  });

  it("splits the task at a later one, once, with everything the new task needs", async () => {
    const seeded = await seedRepeating({
      rule: "FREQ=WEEKLY;COUNT=6",
      touched: { "2027-03-08": { dueDate: "2027-03-09" }, "2027-03-29": "completed" },
    });
    const { userId, listId, id, a, b, tagId, tickedAt } = seeded;
    const { gone } = await seedTasks(userId, listId, ["gone"], { parentId: id, position: "a5" });
    await deleteTask(userId, { id: gone });
    const before = await rowsOf(userId);
    const newTaskId = uuidv7();
    const input = { id, occurrenceDate: "2027-03-15", dueDate: "2027-03-15", startDate: "2027-03-14", newTaskId };

    const result = await changeLaterOccurrences(userId, input);

    expect(result).toMatchObject({
      ok: true,
      task: { id, dueDate: FIRST, completedSubtaskCount: 1 },
      newTask: { id: newTaskId, dueDate: "2027-03-15", tagIds: [tagId], subtaskCount: 2, completedSubtaskCount: 0 },
    });
    expect(await rowOf(userId, newTaskId)).toMatchObject({
      title: "R",
      notes: "Notes",
      priority: 2,
      listId,
      startDate: "2027-03-14",
      occurrenceDate: "2027-03-15",
      completedAt: null,
      repeatOf: null,
    });
    const subtasks = await subtasksOf(userId, newTaskId);
    expect(subtasks).toMatchObject([
      { title: "a", completedAt: null, repeatOf: null },
      { title: "b", completedAt: null, repeatOf: null },
    ]);
    const tagged = (await taskTagsOf(userId)).map((row) => row.taskId);
    expect(tagged.sort()).toEqual([id, b, newTaskId, subtasks[1]?.id].sort());
    const page = await getTaggedTasks(userId, { tagId });
    expect(page.ok && page.tasks.map((task) => task.id)).toContain(newTaskId);

    const byTask = [...(await repeatsOf(userId))].sort((one) => (one.taskId === id ? -1 : 1));
    expect(byTask).toMatchObject([
      { taskId: id, rule: "FREQ=WEEKLY;UNTIL=20270314", startsOn: FIRST },
      { taskId: newTaskId, rule: "FREQ=WEEKLY;COUNT=4", startsOn: "2027-03-15", startDaysBefore: 1 },
    ]);
    expect(await occurrencesOf(userId)).toMatchObject([
      { taskId: id, originalDate: "2027-03-08", state: "moved" },
      { taskId: newTaskId, originalDate: "2027-03-29", state: "completed" },
    ]);
    const old = (await rowsOf(userId)).filter((row) => before.some((each) => each.id === row.id));
    expect(old).toEqual(before.map((row) => (row.id === id ? { ...row, updatedAt: expect.any(Date) } : row)));
    expect((await rowOf(userId, a))?.completedAt).toEqual(tickedAt);
    // The new task is just after the old one.
    const [r, next] = [await rowOf(userId, id), await rowOf(userId, newTaskId)];
    expect(r && next && r.position < next.position && next.position < "a2").toBe(true);

    const after = await everythingOf(userId);
    expect(await changeLaterOccurrences(userId, input)).toEqual(result);
    expect(await everythingOf(userId)).toEqual(after);
  });

  it("refuses what the client took for something else, a taken id, and a rule that does not fit", async () => {
    const [{ userId, id }, theirs] = await Promise.all([seedRepeating(), seedRepeating()]);
    const before = [await everythingOf(userId), await everythingOf(theirs.userId)];
    const current = { id, occurrenceDate: FIRST, dueDate: FIRST };
    const later = { id, occurrenceDate: "2027-03-08", dueDate: "2027-03-08" };

    expect(await changeLaterOccurrences(userId, { ...current, newTaskId: uuidv7() })).toEqual(outOfDate);
    expect(await changeLaterOccurrences(userId, later)).toEqual(outOfDate);
    expect(await changeLaterOccurrences(userId, { ...later, newTaskId: theirs.id })).toEqual(missing);
    expect(await changeLaterOccurrences(userId, { ...current, dueDate: "2027-03-02" })).toEqual(invalid("rule"));
    expect(await changeLaterOccurrences(userId, { ...current, rule: "FREQ=HOURLY" })).toEqual(invalid("rule"));
    expect(await changeLaterOccurrences(userId, { id, occurrenceDate: FIRST })).toEqual(invalid("dueDate"));
    expect([await everythingOf(userId), await everythingOf(theirs.userId)]).toEqual(before);
  });
});

it("after a series of changes, the date on the task's row is what the rule and the rows give", { timeout: 150_000 }, async () => {
  const { userId, id } = await seedRepeating({ rule: "FREQ=DAILY;COUNT=60" });
  // Random but always the same, so that a failure can be repeated.
  let seed = 7;
  const random = (below: number) => {
    seed = (seed * 48_271) % 2_147_483_647;
    return seed % below;
  };

  for (let index = 0; index < 14; index++) {
    const occurrenceDate = (await rowOf(userId, id))?.occurrenceDate;
    if (!occurrenceDate) break;
    const dueDate = addDays(occurrenceDate, random(6));
    const changeId = uuidv7();
    const change = [
      () => moveOccurrence(userId, { id, occurrenceDate, dueDate }),
      () => changeLaterOccurrences(userId, { id, occurrenceDate, dueDate }),
      () => completeOccurrence(userId, { id, occurrenceDate, changeId }),
      () => skipOccurrence(userId, { id, occurrenceDate, changeId }),
    ][random(4)];
    expect(await change?.()).toMatchObject({ ok: true });

    const row = await rowOf(userId, id);
    const stored = await db.transaction((tx) => findRepeat(tx, userId, id));
    if (!row || !stored) throw new Error("expected a task that still repeats");
    const { dueDate: due, dueAt, startDate, startAt, timeZone } = row;
    const dates = { dueDate: due, dueAt, startDate, startAt, timeZone };
    expect(currentOf(seriesOf(stored), "UTC")).toEqual({ originalDate: row.occurrenceDate, dates });
  }
});
