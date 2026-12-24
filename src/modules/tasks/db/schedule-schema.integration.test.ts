import { and, eq, getTableColumns, type SQL, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { deleteTestUsers } from "@/test/auth";
import { db, deleteUsers, newUser, seedList, seedTasks } from "../service/test-data";
import { scheduleUndos, taskOccurrences, taskRepeats } from "./schedule-schema";
import { tasks } from "./schema";

// What the database itself refuses about dates (spec 004, T2), whatever the code does, and the indexes for a range.

afterAll(deleteUsers);

let userId: string;
let listId: string;
let taskId: string;
let theirTaskId: string;

beforeAll(async () => {
  userId = await newUser();
  listId = await seedList(userId);
  taskId = (await seedTasks(userId, listId, ["Mine"])).Mine;
  const otherId = await newUser();
  theirTaskId = (await seedTasks(otherId, await seedList(otherId), ["Theirs"])).Theirs;
});

type Extra = Partial<typeof tasks.$inferInsert>;

const DUE_AT = new Date("2027-03-05T16:00:00Z");
const EARLIER = new Date("2027-03-05T15:00:00Z");
const LATER = new Date("2027-03-05T17:00:00Z");
const timed = { dueAt: DUE_AT, timeZone: "Europe/Budapest" };

const insertTask = (extra: Extra) =>
  db.transaction((tx) => tx.insert(tasks).values({ id: uuidv7(), userId, listId, title: "T", position: "a1", ...extra }));
const insertOccurrence = (extra: Partial<typeof taskOccurrences.$inferInsert>) =>
  db.transaction((tx) =>
    tx.insert(taskOccurrences).values({ taskId, userId, originalDate: "2027-03-05", state: "moved", ...extra }),
  );

const insertRepeat = (extra: Partial<typeof taskRepeats.$inferInsert>) =>
  db.transaction((tx) =>
    tx.insert(taskRepeats).values({ taskId, userId, rule: "FREQ=DAILY", startsOn: "2027-03-05", repeatsFrom: "2027-03-05", ...extra }),
  );

const refusedBy = (constraint: string) => ({ cause: { constraint } });
/** Postgres: "date/time field value out of range". */
const IMPOSSIBLE_DATE = { cause: { code: "22008" } };

/** `name` is the last part of the constraint's name, which the two tables with dates share. */
const wrongDates: [what: string, name: string, dates: Extra][] = [
  ["both kinds of due date", "due_check", { ...timed, dueDate: "2027-03-05" }],
  ["an all-day start after the due date", "start_date_check", { startDate: "2027-03-06", dueDate: "2027-03-05" }],
  ["an all-day start with a timed due date", "start_date_check", { ...timed, startDate: "2027-03-05" }],
  ["a timed start after the due time", "start_at_check", { ...timed, startAt: LATER }],
  ["a timed start with an all-day due date", "start_at_check", { startAt: EARLIER, dueDate: "2027-03-05" }],
  ["a timed date without a zone", "time_zone_check", { dueAt: DUE_AT }],
  ["a zone with an all-day date", "time_zone_check", { dueDate: "2027-03-05", timeZone: "Europe/Budapest" }],
];

describe("the database refuses", () => {
  it.each(wrongDates)("%s, on a task and on a moved occurrence", async (_what, name, dates) => {
    await expect(insertTask(dates)).rejects.toMatchObject(refusedBy(`tasks_${name}`));
    await expect(insertOccurrence(dates)).rejects.toMatchObject(refusedBy(`task_occurrences_${name}`));
  });

  it("a start without a due date, and a date that does not exist", async () => {
    await expect(insertTask({ startDate: "2027-03-05" })).rejects.toMatchObject(refusedBy("tasks_start_date_check"));
    await expect(insertTask({ startAt: EARLIER })).rejects.toMatchObject(refusedBy("tasks_start_at_check"));
    await expect(insertTask({ dueDate: "2027-02-30" })).rejects.toMatchObject(IMPOSSIBLE_DATE);
  });

  it.each<[string, Extra]>([["an all-day", { dueDate: "2027-03-05" }], ["a timed", timed]])(
    "%s date on a subtask",
    async (_what, dates) => {
      await expect(insertTask({ parentId: taskId, ...dates })).rejects.toMatchObject(
        refusedBy("tasks_subtask_dates_check"),
      );
    },
  );

  it("an unknown state, a moved occurrence without a date, and a skipped or completed one with a date", async () => {
    const unknown = { state: "lost" as "moved" };
    await expect(insertOccurrence(unknown)).rejects.toMatchObject(refusedBy("task_occurrences_state_check"));
    await expect(insertOccurrence({})).rejects.toMatchObject(refusedBy("task_occurrences_moved_check"));
    for (const state of ["skipped", "completed"] as const) {
      const row = insertOccurrence({ state, dueDate: "2027-03-06" });
      await expect(row).rejects.toMatchObject(refusedBy("task_occurrences_moved_check"));
    }
  });

  const clock = { clockTime: "17:00", timeZone: "Europe/Budapest" };
  it.each<[string, string, Partial<typeof taskRepeats.$inferInsert>]>([
    ["a clock time without a zone", "time_zone_check", { clockTime: "17:00" }],
    ["a zone without a clock time", "time_zone_check", { timeZone: "Europe/Budapest" }],
    ["a start after the due date", "start_days_before_check", { startDaysBefore: -1 }],
    ["a start time for an all-day task", "start_time_check", { startDaysBefore: 1, startTime: "09:00" }],
    ["a start time without its day", "start_time_check", { ...clock, startTime: "09:00" }],
    ["the day of a timed start without its time", "start_time_check", { ...clock, startDaysBefore: 1 }],
  ])("%s, on a repeat", async (_what, name, extra) => {
    await expect(insertRepeat(extra)).rejects.toMatchObject(refusedBy(`task_repeats_${name}`));
  });

  it("a link to another user's task", async () => {
    const undo = { taskId: theirTaskId, userId, changeId: uuidv7(), snapshot: {} };

    await expect(insertTask({ repeatOf: theirTaskId })).rejects.toMatchObject(refusedBy("tasks_repeat_of_fk"));
    await expect(insertOccurrence({ taskId: theirTaskId, state: "skipped" })).rejects.toMatchObject(
      refusedBy("task_occurrences_task_fk"),
    );
    await expect(insertRepeat({ taskId: theirTaskId })).rejects.toMatchObject(refusedBy("task_repeats_task_fk"));
    await expect(db.transaction((tx) => tx.insert(scheduleUndos).values(undo))).rejects.toMatchObject(
      refusedBy("schedule_undos_task_fk"),
    );
  });
});

describe("the database accepts", () => {
  it("tasks written by code that does not know about dates", async () => {
    const id = uuidv7();
    await db.execute(
      sql`insert into tasks (id, user_id, list_id, title, position) values (${id}, ${userId}, ${listId}, 'Old', 'a5')`,
    );

    const [row] = await db.select().from(tasks).where(eq(tasks.id, id));

    const { dueDate, dueAt, startDate, startAt, timeZone, occurrenceDate, repeatOf } = getTableColumns(tasks);
    const added = { dueDate, dueAt, startDate, startAt, timeZone, occurrenceDate, repeatOf };
    for (const key of Object.keys(added) as (keyof typeof added)[]) expect(row?.[key], key).toBeNull();
  });

  it.each<[string, Partial<typeof taskRepeats.$inferInsert>]>([
    ["an all-day task", {}],
    ["an all-day task that starts on its due date", { startDaysBefore: 0 }],
    ["a timed task", { clockTime: "17:00", timeZone: "UTC" }],
    ["a timed task with a start", { clockTime: "17:00", timeZone: "UTC", startDaysBefore: 0, startTime: "09:00" }],
  ])("the repeat of %s", async (_what, extra) => {
    const { Repeats } = await seedTasks(userId, listId, ["Repeats"]);
    await insertRepeat({ taskId: Repeats, ...extra });
    expect(await db.select().from(taskRepeats).where(eq(taskRepeats.taskId, Repeats))).toHaveLength(1);
  });

  it("a repeating task with everything that belongs to it, and takes it all away with the task or the user", async () => {
    const ownerId = await newUser();
    const ownListId = await seedList(ownerId);
    const seedRepeating = async () => {
      const { Water } = await seedTasks(ownerId, ownListId, ["Water"], { ...timed, occurrenceDate: "2027-03-05" });
      const own = { taskId: Water, userId: ownerId };
      const clock = { clockTime: "17:00", timeZone: "Europe/Budapest" };
      const rule = { rule: "FREQ=DAILY", startsOn: "2027-03-05", ...clock, repeatsFrom: "2027-03-05" };
      await db.insert(taskRepeats).values({ ...own, ...rule });
      await db.insert(taskOccurrences).values([
        { ...own, originalDate: "2027-03-06", state: "moved", ...timed, startAt: EARLIER },
        { ...own, originalDate: "2027-03-07", state: "skipped" },
        { ...own, originalDate: "2027-03-08", state: "completed" },
      ]);
      await db.insert(scheduleUndos).values({ ...own, changeId: uuidv7(), snapshot: {} });
      return Water;
    };
    const countRows = () =>
      Promise.all([taskRepeats, taskOccurrences, scheduleUndos].map((table) => db.$count(table, eq(table.userId, ownerId))));

    const id = await seedRepeating();
    expect(await db.select().from(taskRepeats).where(eq(taskRepeats.taskId, id))).toMatchObject([
      { startsOn: "2027-03-05", clockTime: "17:00:00", repeatsFrom: "2027-03-05" },
    ]);
    expect(await countRows()).toEqual([1, 3, 1]);
    await db.delete(tasks).where(eq(tasks.id, id));
    expect(await countRows()).toEqual([0, 0, 0]);

    const again = await seedRepeating();
    await seedTasks(ownerId, ownListId, ["Copy"], { repeatOf: again, completedAt: new Date() });
    await expect(db.transaction((tx) => tx.delete(tasks).where(eq(tasks.id, again)))).rejects.toMatchObject(
      refusedBy("tasks_repeat_of_fk"),
    );
    await deleteTestUsers([ownerId]);
    expect(await countRows()).toEqual([0, 0, 0]);
  });
});

describe("indexes for a range of days", () => {
  const DAYS = 300;
  const ownTasks = (...conditions: SQL[]) =>
    and(eq(tasks.userId, userId), sql`${tasks.deletedAt} is null`, ...conditions);

  beforeAll(async () => {
    const rows = Array.from({ length: DAYS }, (_, index) => {
      const day = addDays("2027-01-01", index);
      const row = { id: uuidv7(), userId, listId, title: "Dated", position: "a2" };
      const start = index % 100 === 0;
      return [
        { ...row, dueDate: day, startDate: start ? "2026-12-01" : null },
        { ...row, id: uuidv7(), dueAt: new Date(`${day}T09:00:00Z`), timeZone: "UTC" },
      ];
    });
    await db.insert(tasks).values(rows.flat());
  });

  /** The test table is small, so Postgres would rather read all of it. Without that choice, it shows which index fits. */
  async function planOf(where: SQL | undefined): Promise<string> {
    return db.transaction(async (tx) => {
      await tx.execute(sql`analyze ${tasks}`);
      await tx.execute(sql`set local enable_seqscan = off`);
      const query = tx.select({ id: tasks.id }).from(tasks).where(where).getSQL();
      const { rows } = await tx.execute<{ "QUERY PLAN": string }>(sql`explain ${query}`);
      return rows.map((row) => row["QUERY PLAN"]).join("\n");
    });
  }

  it("all-day tasks", async () => {
    const plan = await planOf(ownTasks(sql`${tasks.dueDate} between '2027-03-01' and '2027-03-07'`));
    expect(plan).toContain("tasks_due_date_idx");
  });

  it("timed tasks", async () => {
    const plan = await planOf(ownTasks(sql`${tasks.dueAt} >= '2027-03-01T00:00Z' and ${tasks.dueAt} < '2027-03-08T00:00Z'`));
    expect(plan).toContain("tasks_due_at_idx");
  });

  it("tasks that began before the range and end after it", async () => {
    const hasStart = sql`(${tasks.startDate} is not null or ${tasks.startAt} is not null)`;
    const spans = sql`(${tasks.startDate} < '2027-03-01' and ${tasks.dueDate} > '2027-03-07')`;
    expect(await planOf(ownTasks(hasStart, spans))).toContain("tasks_start_idx");
  });
});
