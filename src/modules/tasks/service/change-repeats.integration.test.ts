import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { deleteTask } from "@/modules/trash/service/trash";
import { describeIsolation } from "@/test/tenancy";
import { deleteUndo } from "../db/schedule-queries";
import { tasks } from "../db/schema";
import * as changeRepeats from "./change-repeats";
import { completeOccurrence, skipOccurrence } from "./repeats";
import { undoDates } from "./schedule";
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
} from "./test-data";

// What only `changeLaterOccurrences` does is in `change-later.integration.test.ts`.

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

vi.mock("../db/schedule-queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("../db/schedule-queries")>();
  return { ...original, deleteUndo: vi.fn(original.deleteUndo) };
});

const { changeLaterOccurrences, countMovedOccurrences, endBeforeOccurrence, moveOccurrence } = changeRepeats;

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

describe("moveOccurrence", () => {
  it("changes the current one alone, with its ticks, and a later one with a row only", async () => {
    const { userId, id, a, tickedAt } = await seedRepeating();
    const before = await everythingOf(userId);

    const dueAt = new Date("2027-03-02T08:00:00Z");
    const result = await moveOccurrence(userId, { id, occurrenceDate: FIRST, dueAt, timeZone: "Europe/Budapest" });
    expect(result).toMatchObject({ ok: true, task: { id, dueDate: null, dueAt, completedSubtaskCount: 1 } });
    expect(await rowOf(userId, id)).toMatchObject({ dueAt, dueDate: null, occurrenceDate: FIRST });
    expect((await rowOf(userId, a))?.completedAt).toEqual(tickedAt);

    expect(await moveOccurrence(userId, { id, occurrenceDate: "2027-03-15", dueDate: "2027-03-16" })).toMatchObject({ ok: true });
    expect(await rowOf(userId, id)).toMatchObject({ dueAt, occurrenceDate: FIRST });
    expect(await occurrencesOf(userId)).toMatchObject([
      { originalDate: FIRST, state: "moved", dueAt },
      { originalDate: "2027-03-15", state: "moved", dueDate: "2027-03-16" },
    ]);
    expect(await repeatsOf(userId)).toEqual(before.repeats);
  });

  it("shows the next one, with open subtasks, when the current one moves behind it", async () => {
    const { userId, id } = await seedRepeating();

    const result = await moveOccurrence(userId, { id, occurrenceDate: FIRST, dueDate: "2027-03-10" });

    expect(result).toMatchObject({ ok: true, task: { dueDate: "2027-03-08", completedSubtaskCount: 0 } });
    expect(await rowOf(userId, id)).toMatchObject({ dueDate: "2027-03-08", occurrenceDate: "2027-03-08" });
    expect(await occurrencesOf(userId)).toMatchObject([{ originalDate: FIRST, state: "moved", dueDate: "2027-03-10" }]);
  });
});

describe("endBeforeOccurrence", () => {
  it("ends the rule, keeps completed ones, and undo gives back exactly the same rows", async () => {
    const { userId, id } = await seedRepeating({
      rule: "FREQ=WEEKLY;COUNT=9",
      touched: { "2027-03-08": { dueDate: "2027-03-10" }, "2027-03-15": "skipped", "2027-04-05": { dueDate: "2027-04-07" } },
    });
    await completeOccurrence(userId, { id, occurrenceDate: "2027-03-29", changeId: uuidv7() });
    const before = await everythingOf(userId);
    const input = { id, occurrenceDate: "2027-03-22", changeId: uuidv7() };

    const result = await endBeforeOccurrence(userId, input);

    expect(result).toMatchObject({ ok: true, task: { id, dueDate: FIRST } });
    const after = await everythingOf(userId);
    expect(after.tasks).toEqual(before.tasks);
    expect(after.repeats).toMatchObject([{ rule: "FREQ=WEEKLY;UNTIL=20270321" }]);
    expect(after.occurrences.map((row) => row.originalDate)).toEqual(["2027-03-08", "2027-03-15"]);
    expect(await endBeforeOccurrence(userId, input)).toEqual(result);
    expect(await everythingOf(userId)).toEqual(after);

    expect(await undoDates(userId, { id, changeId: input.changeId })).toMatchObject({ ok: true });
    // Completing left an "Undo", which this change replaced.
    expect(await everythingOf(userId)).toEqual({ ...before, undos: [] });
  });

  it("is refused for the current one", async () => {
    const { userId, id } = await seedRepeating();
    const before = await everythingOf(userId);
    expect(await endBeforeOccurrence(userId, { id, occurrenceDate: FIRST, changeId: uuidv7() })).toEqual(outOfDate);
    expect(await everythingOf(userId)).toEqual(before);
  });
});

describe("all of them", () => {
  const LATER = "2027-03-08";
  const all: [string, (userId: string, id: string, occurrenceDate?: string) => Promise<unknown>][] = [
    ["moving one", (userId, id, occurrenceDate = FIRST) => moveOccurrence(userId, { id, occurrenceDate, dueDate: "2027-03-20" })],
    [
      "starting again",
      (userId, id, occurrenceDate = FIRST) =>
        changeLaterOccurrences(userId, { id, occurrenceDate, dueDate: "2027-03-03", rule: "FREQ=DAILY" }),
    ],
    [
      "splitting",
      (userId, id, occurrenceDate = LATER) =>
        changeLaterOccurrences(userId, { id, occurrenceDate, dueDate: "2027-03-09", rule: "FREQ=DAILY", newTaskId: uuidv7() }),
    ],
    [
      "ending",
      (userId, id, occurrenceDate = LATER) => endBeforeOccurrence(userId, { id, occurrenceDate, changeId: uuidv7() }),
    ],
    ["counting", (userId, id, occurrenceDate = LATER) => countMovedOccurrences(userId, { id, occurrenceDate })],
  ];

  it.each(all.slice(0, 3))("%s changes nothing when it fails halfway, and makes an earlier undo invalid", async (_what, change) => {
    const { userId, id } = await seedRepeating({ touched: { "2027-03-15": { dueDate: "2027-03-16" } } });
    const changeId = uuidv7();
    await skipOccurrence(userId, { id, occurrenceDate: "2027-03-22", changeId });
    const before = await everythingOf(userId);

    vi.mocked(deleteUndo).mockRejectedValueOnce(new Error("halfway"));
    await expect(change(userId, id)).rejects.toThrow("halfway");
    expect(await everythingOf(userId)).toEqual(before);

    expect(await change(userId, id)).toMatchObject({ ok: true });
    expect(await undoDates(userId, { id, changeId })).toEqual(outOfDate);
  });

  it.each(all)("%s is out of date for one that is over or unknown, and for a task that does not repeat", async (_what, change) => {
    const { userId, id, other } = await seedRepeating({ touched: { [LATER]: "completed" } });
    const before = await everythingOf(userId);
    expect(await change(userId, id, LATER)).toEqual(outOfDate);
    expect(await change(userId, id, "2027-03-09")).toEqual(outOfDate);
    expect(await change(userId, other)).toEqual(outOfDate);
    expect(await change(userId, id, "2027-02-30")).toEqual(invalid("occurrenceDate"));
    expect(await everythingOf(userId)).toEqual(before);
  });

  it.each(all)("%s does not find a task that is unknown, another user's, a subtask or in the trash", async (_what, change) => {
    const [mine, theirs] = await Promise.all([seedRepeating(), seedRepeating()]);
    await deleteTask(mine.userId, { id: mine.id });
    const before = [await everythingOf(mine.userId), await everythingOf(theirs.userId)];
    for (const id of [uuidv7(), theirs.id, mine.a, mine.id]) expect(await change(mine.userId, id)).toEqual(missing);
    expect([await everythingOf(mine.userId), await everythingOf(theirs.userId)]).toEqual(before);
  });

  it("a subtask of a task that is not in the trash is not found either", async () => {
    const { userId, a } = await seedRepeating();
    for (const [, change] of all) expect(await change(userId, a)).toEqual(missing);
  });
});

it("counts the moved dates that a change would lose, and changes nothing", async () => {
  const { userId, id } = await seedRepeating({
    touched: { "2027-03-08": { dueDate: "2027-03-09" }, "2027-03-22": { dueDate: "2027-03-23" }, "2027-03-29": "skipped" },
  });
  const before = await everythingOf(userId);
  expect(await countMovedOccurrences(userId, { id, occurrenceDate: FIRST })).toEqual({ ok: true, count: 2 });
  expect(await countMovedOccurrences(userId, { id, occurrenceDate: "2027-03-15" })).toEqual({ ok: true, count: 1 });
  expect(await countMovedOccurrences(userId, { id, occurrenceDate: "2027-03-22" })).toEqual({ ok: true, count: 0 });
  expect(await everythingOf(userId)).toEqual(before);
});

/** The owner has a repeating task with a title of its own and a moved occurrence. `call` aims at it. */
function repeatCase<Fn>(call: (fn: Fn, otherUserId: string, id: string) => Promise<unknown>) {
  const secret = `Secret ${uuidv7()}`;
  let id = "";
  return {
    seed: async (userId: string) => {
      ({ id } = await seedRepeating({ userId, touched: { "2027-03-15": { dueDate: "2027-03-16" } } }));
      await db.update(tasks).set({ title: secret, notes: secret }).where(eq(tasks.id, id));
      return { markers: [secret, id] };
    },
    call: (fn: Fn, otherUserId: string) => call(fn, otherUserId, id),
    snapshot: everythingOf,
  };
}

const later = { occurrenceDate: "2027-03-08", dueDate: "2027-03-08" };
describeIsolation(changeRepeats, {
  moveOccurrence: repeatCase((fn, userId, id) => fn(userId, { id, ...later })),
  changeLaterOccurrences: repeatCase((fn, userId, id) => fn(userId, { id, ...later, newTaskId: uuidv7() })),
  endBeforeOccurrence: repeatCase((fn, userId, id) => fn(userId, { id, occurrenceDate: "2027-03-08", changeId: uuidv7() })),
  countMovedOccurrences: repeatCase((fn, userId, id) => fn(userId, { id, occurrenceDate: "2027-03-08" })),
});
