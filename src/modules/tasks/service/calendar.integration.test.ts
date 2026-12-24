import { Pool, type QueryConfig } from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { createPool, getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { updateSettings } from "@/modules/settings/service/settings";
import { deleteList, deleteTask, restoreList } from "@/modules/trash/service/trash";
import { describeIsolation } from "@/test/tenancy";
import { parseTestDatabaseUrl } from "@/test/test-database";
import { tasks } from "../db/schema";
import type { TaskDates } from "../domain/schedule";
import * as calendar from "./calendar";
import { completeOccurrence } from "./repeats";
import { completeTask } from "./tasks";
import {
  db,
  deleteUsers,
  everythingOf,
  invalid,
  newUser,
  rowsOf,
  seedList,
  seedRepeating,
  seedTag,
  seedTasks,
} from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

const { getCalendarTasks, getOverdueTasks } = calendar;

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

const BUDAPEST = "Europe/Budapest";

async function newUserIn(timeZone: string) {
  const userId = await newUser();
  expect(await updateSettings(userId, { timeZone, weekStart: 1 })).toMatchObject({ ok: true });
  return { userId, listId: await seedList(userId) };
}

/** Writes a task for each title, and returns their ids. */
async function seedDated(userId: string, listId: string, dated: Record<string, Partial<TaskDates>>) {
  const ids: Record<string, string> = {};
  for (const [title, dates] of Object.entries(dated)) {
    Object.assign(ids, await seedTasks(userId, listId, [title], { ...dates, timeZone: dates.dueAt ? BUDAPEST : null }));
  }
  return ids;
}

async function titlesFrom(userId: string, from: string, to = from) {
  const answer = await getCalendarTasks(userId, { from, to });
  if (!answer.ok) throw new Error(answer.error);
  return answer.tasks.map(({ title }) => title);
}

async function overdueAt(userId: string, now: string) {
  const answer = await getOverdueTasks(userId, { now: new Date(now) });
  if (!answer.ok) throw new Error(answer.error);
  return answer.tasks.map(({ title }) => title);
}

describe("the edges of a day", () => {
  it.each([
    ["UTC", "2027-03-05", "2027-03-05T00:00Z", "2027-03-06T00:00Z"],
    ["Pacific/Auckland", "2027-03-05", "2027-03-04T11:00Z", "2027-03-05T11:00Z"],
    ["America/Los_Angeles", "2027-03-05", "2027-03-05T08:00Z", "2027-03-06T08:00Z"],
    // 23 and 25 hours, and a day without a midnight.
    [BUDAPEST, "2027-03-28", "2027-03-27T23:00Z", "2027-03-28T22:00Z"],
    [BUDAPEST, "2027-10-31", "2027-10-30T22:00Z", "2027-10-31T23:00Z"],
    ["America/Santiago", "2027-09-05", "2027-09-05T04:00Z", "2027-09-06T03:00Z"],
  ])("in %s, %s is from %s to %s", async (timeZone, day, start, end) => {
    const { userId, listId } = await newUserIn(timeZone);
    const minuteBefore = (instant: string) => new Date(new Date(instant).getTime() - 60_000);
    await seedDated(userId, listId, {
      before: { dueAt: minuteBefore(start) },
      first: { dueAt: new Date(start) },
      last: { dueAt: minuteBefore(end) },
      after: { dueAt: new Date(end) },
      "day before": { dueDate: addDays(day, -1) },
      "all day": { dueDate: day },
      "day after": { dueDate: addDays(day, 1) },
    });

    expect(await titlesFrom(userId, day)).toEqual(["all day", "first", "last"]);
    // Two neighbouring ranges give each task once.
    expect(await titlesFrom(userId, addDays(day, -1))).toEqual(["day before", "before"]);
    expect(await titlesFrom(userId, addDays(day, 1))).toEqual(["day after", "after"]);
  });

  it("follow a change of the zone, but only for timed tasks", async () => {
    const { userId, listId } = await newUserIn(BUDAPEST);
    await seedDated(userId, listId, {
      moment: { dueAt: new Date("2027-03-04T23:30Z") },
      day: { dueDate: "2027-03-05" },
    });
    expect(await titlesFrom(userId, "2027-03-05")).toEqual(["day", "moment"]);

    await updateSettings(userId, { timeZone: "America/New_York", weekStart: 1 });

    expect(await getCalendarTasks(userId, { from: "2027-03-05", to: "2027-03-05" })).toMatchObject({
      tasks: [{ title: "day" }],
      timeZone: "America/New_York",
    });
    expect(await titlesFrom(userId, "2027-03-04")).toEqual(["moment"]);
  });
});

describe("the tasks of a range", () => {
  it("have those that began before it or end after it", async () => {
    const { userId, listId } = await newUserIn(BUDAPEST);
    await seedDated(userId, listId, {
      around: { startDate: "2027-02-01", dueDate: "2027-05-01" },
      into: { startDate: "2027-02-01", dueDate: "2027-03-01" },
      "out of": { startDate: "2027-03-07", dueDate: "2027-05-01" },
      over: { startDate: "2027-02-01", dueDate: "2027-02-28" },
      later: { startDate: "2027-03-08", dueDate: "2027-05-01" },
      "timed around": { startAt: new Date("2027-02-01T09:00Z"), dueAt: new Date("2027-05-01T09:00Z") },
      // Until 00:01 on the first day, and from 23:59 on the last. One that ends at 00:00 is only on the day before.
      "timed into": { startAt: new Date("2027-02-28T21:00Z"), dueAt: new Date("2027-02-28T23:01Z") },
      "timed until": { startAt: new Date("2027-02-28T21:00Z"), dueAt: new Date("2027-02-28T23:00Z") },
      "timed out of": { startAt: new Date("2027-03-07T22:59Z"), dueAt: new Date("2027-03-09T09:00Z") },
      "timed over": { startAt: new Date("2027-02-28T21:00Z"), dueAt: new Date("2027-02-28T22:59Z") },
      "timed later": { startAt: new Date("2027-03-07T23:00Z"), dueAt: new Date("2027-03-09T09:00Z") },
    });

    expect(await titlesFrom(userId, "2027-03-01", "2027-03-07")).toEqual([
      "around",
      "into",
      "timed into",
      "timed around",
      "out of",
      "timed out of",
    ]);
  });

  it("are open and completed ones from every list, with their tags and subtasks counted, in one order", async () => {
    const { userId, listId } = await newUserIn(BUDAPEST);
    const work = await seedList(userId, "a1");
    const at = { dueAt: new Date("2027-03-05T09:00Z") };
    const ids = await seedDated(userId, work, { early: { dueAt: new Date("2027-03-05T08:00Z") }, one: at });
    Object.assign(ids, await seedDated(userId, listId, { two: at, day: { dueDate: "2027-03-05" }, none: {} }));
    await seedTasks(userId, listId, ["subtask"], { parentId: ids.two });
    const tagId = await seedTag(userId, "home", ids.two ?? "");
    await completeTask(userId, { id: ids.one });

    const answer = await getCalendarTasks(userId, { from: "2027-03-05", to: "2027-03-05" });
    expect(answer).toMatchObject({
      ok: true,
      tasks: [
        { title: "day", listId },
        { title: "early", listId: work },
        { title: "one", completedAt: expect.any(Date) },
        { title: "two", tagIds: [tagId], subtaskCount: 1, completedSubtaskCount: 0 },
      ],
    });
    expect(await getCalendarTasks(userId, { from: "2027-03-05", to: "2027-03-05" })).toEqual(answer);
  });

  it("have a repeating task once, with its current occurrence, and its completed ones", async () => {
    const { userId, id } = await seedRepeating();
    await updateSettings(userId, { timeZone: BUDAPEST, weekStart: 1 });
    const march = { from: "2027-03-01", to: "2027-03-31" };
    expect(await getCalendarTasks(userId, march)).toMatchObject({ tasks: [{ id, dueDate: "2027-03-01" }] });

    const done = { id, occurrenceDate: "2027-03-01", changeId: uuidv7() };
    expect(await completeOccurrence(userId, done)).toMatchObject({ ok: true });

    const answer = await getCalendarTasks(userId, march);
    if (!answer.ok) throw new Error(answer.error);
    const completed = answer.tasks.filter(({ completedAt }) => completedAt);
    expect(completed).toMatchObject([{ title: "R", dueDate: "2027-03-01" }]);
    expect(answer.tasks.filter((task) => task.id === id).length).toBeLessThanOrEqual(1);
  });

  it("come with the rules of repeating tasks that have later occurrences there, and of those on these days", async () => {
    const touched = { "2027-03-15": "skipped" as const, "2027-03-22": { dueDate: "2027-03-24" } };
    const { userId, id } = await seedRepeating({ touched });
    await updateSettings(userId, { timeZone: BUDAPEST, weekStart: 1 });
    const read = async (from: string, to: string) => {
      const answer = await getCalendarTasks(userId, { from, to });
      if (!answer.ok) throw new Error(answer.error);
      return { ...answer, repeating: answer.repeating.map((task) => task.id), ids: answer.tasks.map((task) => task.id) };
    };

    const first = await read("2027-03-01", "2027-03-07");
    expect(first).toMatchObject({ ids: [id], repeating: [] });
    expect(first.repeats[id]).toMatchObject({
      rule: "FREQ=WEEKLY;BYDAY=MO",
      occurrenceDate: "2027-03-01",
      touched: [
        { originalDate: "2027-03-15", state: "skipped" },
        { originalDate: "2027-03-22", state: "moved", dueDate: "2027-03-24" },
      ],
    });
    const later = await read("2027-03-23", "2027-03-30");
    expect(later).toMatchObject({ ids: [], repeating: [id] });
    expect(later.repeats).toEqual(first.repeats);
    expect(await read("2027-02-01", "2027-02-20")).toMatchObject({ ids: [] });

    await deleteTask(userId, { id });
    expect((await read("2027-03-01", "2027-03-30")).repeats).toEqual({});
  });

  it("have no rule for a task that does not repeat, or that ended before these days", async () => {
    const { userId, listId, id } = await seedRepeating({ rule: "FREQ=WEEKLY;BYDAY=MO;COUNT=2" });
    await seedDated(userId, listId, { once: { dueDate: "2027-04-05" } });
    const april = await getCalendarTasks(userId, { from: "2027-04-01", to: "2027-04-30" });
    expect(april).toMatchObject({ tasks: [{ title: "once" }], repeating: [] });
    expect(april.ok && april.repeats).toEqual({});
    expect(await getCalendarTasks(userId, { from: "2027-03-08", to: "2027-03-08" })).toMatchObject({
      tasks: [],
      repeating: [{ id, occurrenceDate: "2027-03-01" }],
    });
  });

  it("are none from the trash or from a deleted list", async () => {
    const { userId, listId } = await newUserIn(BUDAPEST);
    const { gone = "" } = await seedDated(userId, listId, {
      gone: { dueDate: "2027-03-05" },
      kept: { dueDate: "2027-03-05" },
    });
    await deleteTask(userId, { id: gone });
    expect(await titlesFrom(userId, "2027-03-05")).toEqual(["kept"]);
    expect(await overdueAt(userId, "2027-03-07T12:00Z")).toEqual(["kept"]);

    await deleteList(userId, { id: listId });
    expect(await titlesFrom(userId, "2027-03-05")).toEqual([]);
    expect(await overdueAt(userId, "2027-03-07T12:00Z")).toEqual([]);

    await restoreList(userId, { id: listId });
    expect(await titlesFrom(userId, "2027-03-05")).toEqual(["kept"]);
  });

  it("are refused for more than 366 days, and for days that do not exist", async () => {
    const userId = await newUser();
    const refused = (from: unknown, to: unknown) => getCalendarTasks(userId, { from, to });

    expect(await refused("2028-01-01", "2028-12-31")).toMatchObject({ ok: true });
    expect(await refused("2028-01-01", "2029-01-01")).toEqual(invalid("to"));
    expect(await refused("2027-03-05", "2027-03-04")).toEqual(invalid("to"));
    expect(await refused("2027-02-29", "2027-03-04")).toEqual(invalid("from"));
    expect(await refused("2099-12-31", "2100-01-01")).toEqual(invalid("to"));
    expect(await refused("2099-12-31", "2099-12-31")).toMatchObject({ ok: true });
    expect(await refused(null, null)).toEqual(invalid("from", "to"));
    expect(await getCalendarTasks(userId, undefined)).toMatchObject({ ok: false, error: "invalid" });
  });
});

describe("what is overdue", () => {
  it("is what is open and whose day has ended or minute has come, the oldest first", async () => {
    const { userId, listId } = await newUserIn(BUDAPEST);
    const ids = await seedDated(userId, listId, {
      now: { dueAt: new Date("2027-03-04T11:00Z") },
      "in a minute": { dueAt: new Date("2027-03-04T11:01Z") },
      today: { dueDate: "2027-03-04" },
      "yesterday at nine": { dueAt: new Date("2027-03-03T08:00Z") },
      yesterday: { dueDate: "2027-03-03" },
      "long ago": { startDate: "2020-01-01", dueDate: "2020-02-01" },
      done: { dueDate: "2027-03-01" },
      undated: {},
    });
    await completeTask(userId, { id: ids.done });

    expect(await overdueAt(userId, "2027-03-04T11:00:30Z")).toEqual([
      "long ago",
      "yesterday",
      "yesterday at nine",
      "now",
    ]);
  });

  it("needs a moment", async () => {
    const userId = await newUser();
    expect(await getOverdueTasks(userId, { now: null })).toEqual(invalid("now"));
    expect(await getOverdueTasks(userId, { now: "2027-03-04" })).toEqual(invalid("now"));
  });

  it("begins at midnight in the user's zone", async () => {
    const { userId, listId } = await newUserIn("Pacific/Auckland");
    await seedDated(userId, listId, { day: { dueDate: "2027-03-04" } });

    expect(await overdueAt(userId, "2027-03-04T10:59:59Z")).toEqual([]);
    expect(await overdueAt(userId, "2027-03-04T11:00:00Z")).toEqual(["day"]);
  });
});

describe("the queries", () => {
  let userId: string;

  beforeAll(async () => {
    const user = await newUserIn(BUDAPEST);
    userId = user.userId;
    const rows = Array.from({ length: 300 }, (_, index) => {
      const day = addDays("2027-01-01", index);
      const row = { userId, listId: user.listId, title: "Dated", position: "a2" };
      return [
        { ...row, id: uuidv7(), dueDate: day, startDate: index % 100 === 0 ? "2026-12-01" : null },
        { ...row, id: uuidv7(), dueAt: new Date(`${day}T09:00:00Z`), timeZone: "UTC" },
      ];
    });
    await db.insert(tasks).values(rows.flat());
  });

  const range = () => getCalendarTasks(userId, { from: "2027-03-01", to: "2027-03-07" });
  const overdue = () => getOverdueTasks(userId, { now: "2027-01-08T12:00:00.000Z" });

  /** What `read` sends to the database. */
  async function queriesOf(read: () => Promise<unknown>) {
    const query = vi.spyOn(Pool.prototype, "query");
    try {
      await read();
      return query.mock.calls.map(([config, values]) => ({
        text: (config as unknown as QueryConfig).text,
        values: values as unknown as unknown[],
      }));
    } finally {
      query.mockRestore();
    }
  }

  it("are as many, however many tasks there are", async () => {
    const { userId: other } = await seedRepeating();
    expect(await queriesOf(range)).toHaveLength(4);
    expect(await queriesOf(overdue)).toHaveLength(2);
    expect(await queriesOf(() => getCalendarTasks(other, { from: "2027-01-01", to: "2027-12-31" }))).toHaveLength(4);
    // One more for tasks that only have later occurrences there.
    expect(await queriesOf(() => getCalendarTasks(other, { from: "2027-04-01", to: "2027-04-30" }))).toHaveLength(5);
  });

  // The test table is small, so Postgres would rather read all of it. Without that choice, it shows which indexes fit.
  it.each([
    ["a range", range],
    ["what is overdue", overdue],
  ])("use the indexes for dates: %s", async (_name, read) => {
    // The first is for the settings.
    const sent = (await queriesOf(read)).at(1);
    const pool = createPool(parseTestDatabaseUrl(process.env));
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("analyze tasks");
      await client.query("set local enable_seqscan = off");
      const { rows } = await client.query<{ "QUERY PLAN": string }>(`explain ${sent?.text}`, sent?.values);
      const plan = rows.map((row) => row["QUERY PLAN"]).join("\n");
      for (const part of ["BitmapOr", "tasks_due_date_idx", "tasks_due_at_idx"]) expect(plan).toContain(part);
    } finally {
      await client.query("rollback");
      client.release();
      await pool.end();
    }
  });
});

/** The owner has a task in the range that is overdue too. */
const seedSecret = async (ownerId: string) => {
  const title = `secret ${uuidv7()}`;
  const listId = await seedList(ownerId);
  const { [title]: id = "" } = await seedTasks(ownerId, listId, [title], { dueDate: "2027-03-05" });
  return { markers: [title, id, listId] };
};

/** The same with a repeating task, whose later occurrences are in the range. It has a rule and a date of its own. */
const seedRepeatingSecret = async (ownerId: string) => {
  const { markers } = await seedSecret(ownerId);
  const rule = "FREQ=WEEKLY;INTERVAL=2;BYDAY=TU";
  const { id } = await seedRepeating({
    userId: ownerId,
    rule,
    startsOn: "2027-02-16",
    repeatsFrom: "2027-02-16",
    touched: { "2027-03-02": { dueDate: "2027-03-03" } },
  });
  return { markers: [...markers, id, rule] };
};

describeIsolation(calendar, {
  getCalendarTasks: {
    seed: seedRepeatingSecret,
    // The other user has a repeating task too, so that every query runs.
    call: async (fn, otherUserId) => {
      await seedRepeating({ userId: otherUserId, startsOn: "2027-02-01", repeatsFrom: "2027-02-01" });
      return fn(otherUserId, { from: "2027-03-01", to: "2027-03-31" });
    },
    snapshot: everythingOf,
  },
  getOverdueTasks: {
    seed: seedSecret,
    call: (fn, otherUserId) => fn(otherUserId, { now: new Date("2027-04-01T12:00Z") }),
    snapshot: rowsOf,
  },
});
