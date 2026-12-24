import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { completeOccurrence, removeRepeat, startRepeat } from "./repeats";
import {
  db,
  deleteUsers,
  everythingOf,
  invalid,
  newUser,
  occurrencesOf,
  repeatsOf,
  rowsOf,
  seedList,
  seedRepeating,
  seedTasks,
  undosOf,
} from "./test-data";

// The isolation cases, and what is refused for every function, are in `repeats.integration.test.ts`.

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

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

const rowOf = async (userId: string, id: string) => (await rowsOf(userId)).find((row) => row.id === id);

describe("startRepeat", () => {
  it("moves the dates to the first one that fits, and stores the rule in its one spelling", async () => {
    const userId = await newUser();
    const listId = await seedList(userId);
    const { A } = await seedTasks(userId, listId, ["A"], { startDate: "2027-03-02", dueDate: "2027-03-03" });

    const input = { id: A, rule: "BYDAY=TH,MO;WKST=MO;INTERVAL=1;FREQ=WEEKLY" };
    const result = await startRepeat(userId, input);

    expect(result).toMatchObject({ ok: true, task: { id: A, startDate: "2027-03-03", dueDate: "2027-03-04" } });
    expect(await repeatsOf(userId)).toEqual([
      {
        taskId: A,
        userId,
        rule: "FREQ=WEEKLY;BYDAY=MO,TH",
        startsOn: "2027-03-04",
        clockTime: null,
        timeZone: null,
        startDaysBefore: 1,
        startTime: null,
        repeatsFrom: "2027-03-04",
      },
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
    expect(await repeatsOf(userId)).toMatchObject([{ clockTime: "09:00:00", timeZone: "Europe/Budapest", startsOn: "2027-03-22" }]);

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
    await completeOccurrence(seeded.userId, { id: seeded.id, occurrenceDate: "2027-03-01", changeId: uuidv7() });
    const before = await rowsOf(seeded.userId);

    expect(await removeRepeat(seeded.userId, { id: seeded.id })).toEqual({ ok: true });
    expect(await removeRepeat(seeded.userId, { id: seeded.id })).toEqual({ ok: true });

    const expected = before.map((row) => (row.id === seeded.id ? { ...row, occurrenceDate: null, updatedAt: expect.any(Date) } : row));
    expect(await rowsOf(seeded.userId)).toEqual(expected);
    expect(await rowOf(seeded.userId, seeded.id)).toMatchObject({ dueDate: "2027-03-08", completedAt: null });
    expect([await repeatsOf(seeded.userId), await occurrencesOf(seeded.userId), await undosOf(seeded.userId)]).toEqual([[], [], []]);
  });
});
