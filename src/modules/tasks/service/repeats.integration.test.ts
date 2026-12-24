import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { updateSettings } from "@/modules/settings/service/settings";
import { deleteTask } from "@/modules/trash/service/trash";
import { describeIsolation } from "@/test/tenancy";
import { replaceTicks } from "../db/copy-queries";
import { tasks } from "../db/schema";
import { NO_DATES } from "../domain/schedule";
import * as repeats from "./repeats";
import { getOpenTaskCounts } from "./task-pages";
import { completeTask } from "./tasks";
import {
  db,
  deleteUsers,
  everythingOf,
  invalid,
  missing,
  newUser,
  occurrencesOf,
  repeatsOf,
  rowsOf,
  seedList,
  seedRepeating,
  seedTasks,
  taskTagsOf,
  undosOf,
} from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

vi.mock("../db/copy-queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("../db/copy-queries")>();
  return { ...original, replaceTicks: vi.fn(original.replaceTicks) };
});

const { completeOccurrence, removeRepeat, skipOccurrence, startRepeat } = repeats;

const NOW = new Date("2027-03-01T12:00:00Z");
const outOfDate = { ok: false, error: "out_of_date" };

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
  // Only the date: the connection to the database needs real timers.
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(deleteUsers);

type Seeded = Awaited<ReturnType<typeof seedRepeating>>;

const change = (seeded: Seeded, occurrenceDate: string) => ({ id: seeded.id, occurrenceDate, changeId: uuidv7() });

const rowOf = async (userId: string, id: string) => (await rowsOf(userId)).find((row) => row.id === id);

/** The completed copies of the repeating task, each with its subtasks in order. */
async function copiesOf({ userId, id }: Seeded) {
  const rows = await rowsOf(userId);
  const byPosition = (a: { position: string }, b: { position: string }) => (a.position < b.position ? -1 : 1);
  return rows
    .filter((row) => row.repeatOf === id)
    .map((copy) => ({ copy, subtasks: rows.filter((row) => row.parentId === copy.id).sort(byPosition) }));
}

describe("startRepeat", () => {
  it("moves the dates to the first one that fits, and stores the rule in its one spelling", async () => {
    const userId = await newUser();
    const listId = await seedList(userId);
    const { A } = await seedTasks(userId, listId, ["A"], { startDate: "2027-03-02", dueDate: "2027-03-03" });

    const input = { id: A, rule: "BYDAY=TH,MO;WKST=MO;INTERVAL=1;FREQ=WEEKLY" };
    const result = await startRepeat(userId, input);

    expect(result).toMatchObject({ ok: true, task: { id: A, startDate: "2027-03-03", dueDate: "2027-03-04" } });
    expect(await repeatsOf(userId)).toEqual([
      { taskId: A, userId, rule: "FREQ=WEEKLY;BYDAY=MO,TH", startsOn: "2027-03-04", clockTime: null, repeatsFrom: "2027-03-04" },
    ]);
    expect((await rowOf(userId, A))?.occurrenceDate).toBe("2027-03-04");

    const before = await everythingOf(userId);
    expect(await startRepeat(userId, input)).toEqual(result);
    expect(await startRepeat(userId, { id: A, rule: "FREQ=DAILY" })).toEqual(outOfDate);
    expect(await everythingOf(userId)).toEqual(before);
  });

  it("keeps the clock time of a timed task in its own zone", async () => {
    const userId = await newUser();
    const dates = { dueAt: new Date("2027-03-22T08:00:00Z"), timeZone: "Europe/Budapest" };
    const { A } = await seedTasks(userId, await seedList(userId), ["A"], dates);

    await startRepeat(userId, { id: A, rule: "FREQ=WEEKLY" });
    expect(await repeatsOf(userId)).toMatchObject([{ clockTime: "09:00:00", startsOn: "2027-03-22" }]);

    await completeOccurrence(userId, { id: A, occurrenceDate: "2027-03-22", changeId: uuidv7() });
    expect((await rowOf(userId, A))?.dueAt).toEqual(new Date("2027-03-29T07:00:00Z"));
  });

  it("refuses a wrong rule, one without any date, a task without a due date, and a completed one", async () => {
    const userId = await newUser();
    const listId = await seedList(userId);
    const { A } = await seedTasks(userId, listId, ["A"], { dueDate: "2027-03-03" });
    const { B } = await seedTasks(userId, listId, ["B"]);
    const { C } = await seedTasks(userId, listId, ["C"], { dueDate: "2027-03-03", completedAt: NOW });
    const before = await everythingOf(userId);

    expect(await startRepeat(userId, { id: A, rule: "FREQ=HOURLY" })).toEqual(invalid("rule"));
    expect(await startRepeat(userId, { id: A, rule: "FREQ=WEEKLY;BYDAY=MO;UNTIL=20270304" })).toEqual(invalid("rule"));
    expect(await startRepeat(userId, { id: B, rule: "FREQ=DAILY" })).toEqual(invalid("dueDate"));
    expect(await startRepeat(userId, { id: C, rule: "FREQ=DAILY" })).toEqual(outOfDate);
    expect(await everythingOf(userId)).toEqual(before);
  });
});

describe("removeRepeat", () => {
  it("keeps the task with the date of its current occurrence, its ticks and its copies", async () => {
    const seeded = await seedRepeating({ touched: { "2027-03-15": "skipped" } });
    await completeOccurrence(seeded.userId, change(seeded, "2027-03-01"));
    const before = await rowsOf(seeded.userId);

    expect(await removeRepeat(seeded.userId, { id: seeded.id })).toEqual({ ok: true });
    expect(await removeRepeat(seeded.userId, { id: seeded.id })).toEqual({ ok: true });

    const expected = before.map((row) => (row.id === seeded.id ? { ...row, occurrenceDate: null, updatedAt: expect.any(Date) } : row));
    expect(await rowsOf(seeded.userId)).toEqual(expected);
    expect(await rowOf(seeded.userId, seeded.id)).toMatchObject({ dueDate: "2027-03-08", completedAt: null });
    expect([await repeatsOf(seeded.userId), await occurrencesOf(seeded.userId), await undosOf(seeded.userId)]).toEqual([[], [], []]);
  });
});

describe("completing the current occurrence", () => {
  it("leaves a completed copy just before the task, which moves on with open subtasks", async () => {
    const seeded = await seedRepeating();
    const { userId, id, a, b, tagId, tickedAt } = seeded;
    const before = await rowOf(userId, id);

    const result = await completeTask(userId, change(seeded, "2027-03-01"));

    const [made] = await copiesOf(seeded);
    if (!made) throw new Error("expected a completed copy");
    const { copy, subtasks } = made;
    expect(result).toMatchObject({ ok: true, task: { id, dueDate: "2027-03-08" }, copy: { id: copy.id, tagIds: [tagId] } });
    expect(copy).toMatchObject({
      title: "R",
      notes: "Notes",
      priority: 2,
      dueDate: "2027-03-01",
      occurrenceDate: "2027-03-01",
      completedAt: NOW,
    });
    expect(copy.position > "a0" && copy.position < "a1").toBe(true);
    expect(subtasks).toMatchObject([
      { title: "a", repeatOf: a, completedAt: tickedAt },
      { title: "b", repeatOf: b, completedAt: NOW },
    ]);
    const tagged = (await taskTagsOf(userId)).map((row) => row.taskId);
    expect(tagged.sort()).toEqual([id, b, copy.id, subtasks[1]?.id].sort());

    expect(await rowOf(userId, id)).toEqual({
      ...before,
      dueDate: "2027-03-08",
      occurrenceDate: "2027-03-08",
      updatedAt: expect.any(Date),
    });
    expect([(await rowOf(userId, a))?.completedAt, (await rowOf(userId, b))?.completedAt]).toEqual([null, null]);
    expect(await repeatsOf(userId)).toMatchObject([{ repeatsFrom: "2027-03-08" }]);
    expect(await getOpenTaskCounts(userId)).toEqual({ [seeded.listId]: 3 });
  });

  it("completes one occurrence when two requests arrive at once, or one arrives again", async () => {
    const seeded = await seedRepeating();
    const { userId } = seeded;

    const results = await Promise.all([1, 2].map(() => completeOccurrence(userId, change(seeded, "2027-03-01"))));

    expect(results).toMatchObject([{ ok: true }, { ok: true }]);
    expect(await copiesOf(seeded)).toHaveLength(1);
    const before = await everythingOf(userId);
    expect(before.repeats).toMatchObject([{ repeatsFrom: "2027-03-08" }]);
    expect(await completeOccurrence(userId, change(seeded, "2027-03-01"))).toMatchObject({ ok: true, copy: null });
    expect(await everythingOf(userId)).toEqual(before);
  });

  it("goes to the first occurrence that is not before today in the user's zone", async () => {
    const seeded = await seedRepeating({ rule: "FREQ=DAILY" });
    await updateSettings(seeded.userId, { timeZone: "Pacific/Auckland", weekStart: 1 });
    // 5 March in Auckland already.
    vi.setSystemTime(new Date("2027-03-04T12:00:00Z"));

    await completeOccurrence(seeded.userId, change(seeded, "2027-03-01"));

    expect(await rowOf(seeded.userId, seeded.id)).toMatchObject({ dueDate: "2027-03-05", occurrenceDate: "2027-03-05" });
  });

  it("goes to one that was moved, and deletes rows that no longer matter", async () => {
    const seeded = await seedRepeating({
      touched: { "2027-03-08": "skipped", "2027-03-15": { dueDate: "2027-03-17" }, "2027-03-29": "completed" },
    });

    await completeOccurrence(seeded.userId, change(seeded, "2027-03-01"));

    expect(await rowOf(seeded.userId, seeded.id)).toMatchObject({ dueDate: "2027-03-17", occurrenceDate: "2027-03-15" });
    expect(await repeatsOf(seeded.userId)).toMatchObject([{ repeatsFrom: "2027-03-22" }]);
    expect((await occurrencesOf(seeded.userId)).map((row) => row.originalDate)).toEqual(["2027-03-15", "2027-03-29"]);
  });

  it.each([
    ["completing", completeOccurrence],
    ["skipping", skipOccurrence],
  ])("completes the task itself after the last one, without a copy: %s", async (_what, pass) => {
    const seeded = await seedRepeating({ rule: "FREQ=WEEKLY;COUNT=1" });
    const { userId, id, b } = seeded;

    expect(await pass(userId, change(seeded, "2027-03-01"))).toMatchObject({ ok: true, task: { id, completedAt: NOW } });
    const before = await everythingOf(userId);
    expect(await pass(userId, change(seeded, "2027-03-01"))).toMatchObject({ ok: true });

    expect(await everythingOf(userId)).toEqual(before);
    expect(await copiesOf(seeded)).toEqual([]);
    expect(await rowOf(userId, id)).toMatchObject({ dueDate: "2027-03-01", completedAt: NOW });
    expect((await rowOf(userId, b))?.completedAt).toEqual(NOW);
    expect(before.repeats).toEqual([]);
  });
});

describe("a later occurrence", () => {
  it("is completed ahead with all its subtasks, and leaves the task and its ticks alone", async () => {
    const seeded = await seedRepeating({ touched: { "2027-03-15": { dueDate: "2027-03-17" } } });
    const { userId, id, a } = seeded;
    const before = await rowOf(userId, id);

    await completeOccurrence(userId, change(seeded, "2027-03-15"));

    expect(await copiesOf(seeded)).toMatchObject([
      {
        copy: { dueDate: "2027-03-17", occurrenceDate: "2027-03-15" },
        subtasks: [{ completedAt: NOW }, { completedAt: NOW }],
      },
    ]);
    expect(await rowOf(userId, id)).toEqual({ ...before, updatedAt: expect.any(Date) });
    expect((await rowOf(userId, a))?.completedAt).toEqual(seeded.tickedAt);
    expect(await occurrencesOf(userId)).toEqual([
      { ...NO_DATES, userId, taskId: id, originalDate: "2027-03-15", state: "completed" },
    ]);
  });

  it("is skipped with a row only", async () => {
    const seeded = await seedRepeating();
    const before = await everythingOf(seeded.userId);

    expect(await skipOccurrence(seeded.userId, change(seeded, "2027-03-08"))).toMatchObject({ ok: true });

    const after = await everythingOf(seeded.userId);
    expect(after.tasks).toEqual(before.tasks);
    expect(after.occurrences).toMatchObject([{ originalDate: "2027-03-08", state: "skipped" }]);
  });
});

describe("what changes nothing", () => {
  it("fails halfway", async () => {
    const seeded = await seedRepeating();
    const before = await everythingOf(seeded.userId);
    for (const pass of [completeOccurrence, skipOccurrence]) {
      vi.mocked(replaceTicks).mockRejectedValueOnce(new Error("halfway"));
      await expect(pass(seeded.userId, change(seeded, "2027-03-01"))).rejects.toThrow("halfway");
      expect(await everythingOf(seeded.userId)).toEqual(before);
    }
  });

  it("names no occurrence, or one that the rule does not have, or a task that does not repeat", async () => {
    const seeded = await seedRepeating();
    const { userId, id, other } = seeded;
    const before = await everythingOf(userId);

    expect(await completeTask(userId, { id })).toEqual(invalid("occurrenceDate"));
    expect(await completeTask(userId, { id, occurrenceDate: "2027-02-30" })).toEqual(invalid("occurrenceDate", "changeId"));
    expect(await completeOccurrence(userId, change(seeded, "2027-03-02"))).toEqual(outOfDate);
    expect(await skipOccurrence(userId, { ...change(seeded, "2027-03-01"), id: other })).toEqual(outOfDate);
    expect(await everythingOf(userId)).toEqual(before);
  });

  it("is for a task that is unknown, another user's, a subtask or in the trash", async () => {
    const [mine, theirs] = await Promise.all([seedRepeating(), seedRepeating()]);
    const { gone } = await seedTasks(mine.userId, mine.listId, ["gone"], { dueDate: "2027-03-01" });
    await deleteTask(mine.userId, { id: gone });
    const before = [await everythingOf(mine.userId), await everythingOf(theirs.userId)];

    for (const id of [uuidv7(), theirs.id, mine.a, gone]) {
      const input = { ...change(mine, "2027-03-01"), id };
      expect(await startRepeat(mine.userId, { id, rule: "FREQ=DAILY" })).toEqual(missing);
      expect(await removeRepeat(mine.userId, { id })).toEqual(missing);
      expect(await completeOccurrence(mine.userId, input)).toEqual(missing);
      expect(await skipOccurrence(mine.userId, input)).toEqual(missing);
    }
    expect([await everythingOf(mine.userId), await everythingOf(theirs.userId)]).toEqual(before);
  });
});

/** The owner has a repeating task with a title of its own. `call` aims at it. */
function repeatCase<Fn>(call: (fn: Fn, otherUserId: string, id: string) => Promise<unknown>) {
  const secret = `Secret ${uuidv7()}`;
  let id = "";
  return {
    seed: async (userId: string) => {
      const listId = await seedList(userId);
      const seeded = await seedTasks(userId, listId, [secret], { dueDate: "2027-03-01" });
      id = seeded[secret] ?? "";
      await startRepeat(userId, { id, rule: "FREQ=WEEKLY" });
      await db.update(tasks).set({ notes: secret }).where(eq(tasks.id, id));
      return { markers: [secret, id] };
    },
    call: (fn: Fn, otherUserId: string) => call(fn, otherUserId, id),
    snapshot: everythingOf,
  };
}

const first = { occurrenceDate: "2027-03-01", changeId: uuidv7() };
describeIsolation(repeats, {
  startRepeat: repeatCase((fn, userId, id) => fn(userId, { id, rule: "FREQ=DAILY" })),
  removeRepeat: repeatCase((fn, userId, id) => fn(userId, { id })),
  completeOccurrence: repeatCase((fn, userId, id) => fn(userId, { id, ...first })),
  skipOccurrence: repeatCase((fn, userId, id) => fn(userId, { id, ...first })),
});
