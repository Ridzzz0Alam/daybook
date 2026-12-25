import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { deleteList, deleteTask, deleteTaskForGood, restoreList, restoreTask } from "@/modules/trash/service/trash";
import { describeInMachineZones } from "@/test/machine-zones";
import { describeIsolation } from "@/test/tenancy";
import { deleteUndo } from "../db/schedule-queries";
import { NO_DATES, type TaskDates } from "../domain/schedule";
import * as schedule from "./schedule";
import { getCompletedTasks, getOpenTasks, getTask, getTaggedTasks } from "./task-pages";
import { completeTask, createTask, moveTaskToList } from "./tasks";
import {
  db,
  deleteUsers,
  everythingOf,
  invalid,
  missing,
  newUser,
  repeatsOf,
  rowsOf,
  seedList,
  seedTag,
  seedTasks,
  undosOf,
} from "./test-data";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

vi.mock("../db/schedule-queries", async (importOriginal) => {
  const original = await importOriginal<typeof import("../db/schedule-queries")>();
  return { ...original, deleteUndo: vi.fn(original.deleteUndo) };
});

const { removeDates, setDates, undoDates } = schedule;

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterAll(deleteUsers);

const outOfDate = { ok: false, error: "out_of_date" };
const allDay = { startDate: "2027-03-01", dueDate: "2027-03-05" };
const timed = {
  startAt: new Date("2027-03-05T15:00:00Z"),
  dueAt: new Date("2027-03-05T16:00:00Z"),
  timeZone: "Europe/Budapest",
};
const full = (dates: Partial<TaskDates>): TaskDates => ({ ...NO_DATES, ...dates });

/** A list with one task, "A", that has these dates. */
async function seedTask(dates: Partial<TaskDates> = {}) {
  const userId = await newUser();
  const listId = await seedList(userId);
  const { A } = await seedTasks(userId, listId, ["A"], dates);
  return { userId, listId, id: A };
}

/** The dates of the user's only task, straight from the table. */
async function storedDates(userId: string): Promise<TaskDates> {
  const [row] = await rowsOf(userId);
  if (!row) throw new Error("expected a task");
  const { dueDate, dueAt, startDate, startAt, timeZone } = row;
  return { dueDate, dueAt, startDate, startAt, timeZone };
}

describeInMachineZones("dates that are saved and read", () => {
  it.each([
    ["all-day", allDay],
    ["timed", timed],
  ])("come back the same everywhere a task is shown: %s", async (_kind, dates) => {
    const { userId, listId, id } = await seedTask();
    const tagId = await seedTag(userId, "home", id);

    expect(await setDates(userId, { id, ...dates })).toEqual({ ok: true });

    const shown = { id, ...full(dates) };
    expect(await getOpenTasks(userId, { listId })).toMatchObject({ tasks: [shown] });
    expect(await getTaggedTasks(userId, { tagId })).toMatchObject({ tasks: [shown] });
    expect(await getTask(userId, { id })).toMatchObject({ task: shown });
    await completeTask(userId, { id });
    expect(await getCompletedTasks(userId, { listId })).toMatchObject({ tasks: [shown] });
  });

  it("are in the table as the calendar date and the instant that were given", async () => {
    const { userId, id } = await seedTask();
    const inTable = async () => {
      const { rows } = await db.execute(
        `select due_date::text, to_char(due_at at time zone 'UTC', 'YYYY-MM-DD HH24:MI') as due_at from tasks where id = '${id}'`,
      );
      return rows;
    };

    await setDates(userId, { id, ...allDay });
    expect(await inTable()).toEqual([{ due_date: "2027-03-05", due_at: null }]);
    await setDates(userId, { id, ...timed });
    expect(await inTable()).toEqual([{ due_date: null, due_at: "2027-03-05 16:00" }]);
  });
});

describe("setDates", () => {
  it("replaces all dates, also by those of the other kind", async () => {
    const { userId, id } = await seedTask(allDay);

    // As JSON, the way a native app or a route sends it.
    expect(await setDates(userId, JSON.parse(JSON.stringify({ id, ...timed })))).toEqual({ ok: true });
    expect(await storedDates(userId)).toEqual(full(timed));

    expect(await setDates(userId, { id, dueDate: "2027-04-01" })).toEqual({ ok: true });
    expect(await storedDates(userId)).toEqual(full({ dueDate: "2027-04-01" }));
  });

  it("changes neither the place of the task nor anything else about it", async () => {
    const { userId, id } = await seedTask();
    const [before] = await rowsOf(userId);

    await setDates(userId, { id, ...allDay });

    expect(await rowsOf(userId)).toEqual([{ ...before, ...allDay, updatedAt: expect.any(Date) }]);
  });

  it("makes an open task repeat with a rule, once, from the first date that fits", async () => {
    const { userId, id } = await seedTask(allDay);
    const input = { id, dueDate: "2027-03-05", rule: "FREQ=WEEKLY;BYDAY=MO" };

    expect(await setDates(userId, input)).toEqual({ ok: true });
    // As when the answer was lost.
    expect(await setDates(userId, input)).toEqual({ ok: true });

    expect(await rowsOf(userId)).toMatchObject([{ ...full({ dueDate: "2027-03-08" }), occurrenceDate: "2027-03-08" }]);
    expect(await repeatsOf(userId)).toMatchObject([{ rule: input.rule, startsOn: "2027-03-08" }]);
    const before = await everythingOf(userId);
    expect(await setDates(userId, { ...input, rule: "FREQ=DAILY" })).toEqual(outOfDate);
    expect(await setDates(userId, { ...input, dueDate: "2027-03-09" })).toEqual(outOfDate);
    expect(await everythingOf(userId)).toEqual(before);
  });

  it("refuses a rule for a completed task, and one without a date", async () => {
    const { userId, id } = await seedTask();
    expect(await setDates(userId, { id, rule: "FREQ=DAILY" })).toEqual(invalid("dueDate"));
    expect(await setDates(userId, { id, dueDate: "2027-03-05", rule: "FREQ=DAILY;UNTIL=20270304" })).toEqual(invalid("rule"));
    await completeTask(userId, { id });
    expect(await setDates(userId, { id, dueDate: "2027-03-05", rule: "FREQ=DAILY" })).toEqual(outOfDate);
    expect(await repeatsOf(userId)).toEqual([]);
    expect(await storedDates(userId)).toEqual(NO_DATES);
  });

  it("refuses impossible dates and stores nothing", async () => {
    const { userId, id } = await seedTask(allDay);
    const before = await rowsOf(userId);

    expect(await setDates(userId, { id, dueDate: "2027-02-30" })).toEqual(invalid("dueDate"));
    expect(await setDates(userId, { id, dueDate: "2100-01-01" })).toEqual(invalid("dueDate"));
    expect(await setDates(userId, { id, startDate: "2027-03-06", dueDate: "2027-03-05" })).toEqual(invalid("startDate"));
    expect(await setDates(userId, { id, ...timed, timeZone: "Mars/Olympus" })).toEqual(invalid("timeZone"));
    expect(await setDates(userId, { id, dueAt: "tomorrow", timeZone: "UTC" })).toEqual(invalid("dueAt"));
    expect(await setDates(userId, { id })).toEqual(invalid("dueDate"));
    expect(await rowsOf(userId)).toEqual(before);
  });
});

describe("createTask with dates", () => {
  it.each([
    ["all-day", allDay],
    ["timed", timed],
  ])("stores them and answers with them: %s", async (_kind, dates) => {
    const userId = await newUser();
    const listId = await seedList(userId);

    const result = await createTask(userId, { id: uuidv7(), listId, title: "A", ...dates });

    expect(result).toMatchObject({ ok: true, task: full(dates) });
    expect(await storedDates(userId)).toEqual(full(dates));
  });

  it("refuses impossible dates and adds no task", async () => {
    const userId = await newUser();
    const input = { id: uuidv7(), listId: await seedList(userId), title: "A" };

    expect(await createTask(userId, { ...input, dueDate: "2027-02-30" })).toEqual(invalid("dueDate"));
    expect(await createTask(userId, { ...input, startDate: "2027-03-01" })).toEqual(invalid("startDate"));
    expect(await rowsOf(userId)).toEqual([]);
  });
});

describe("removeDates and undoDates", () => {
  it.each([
    ["all-day", allDay],
    ["timed", timed],
  ])("removes the due date and the start, and brings both back once: %s", async (_kind, dates) => {
    const { userId, id } = await seedTask(dates);
    const changeId = uuidv7();

    expect(await removeDates(userId, { id, changeId })).toEqual({ ok: true });
    expect(await storedDates(userId)).toEqual(NO_DATES);

    expect(await undoDates(userId, { id, changeId })).toEqual({ ok: true, dates: full(dates) });
    expect(await storedDates(userId)).toEqual(full(dates));
    expect(await undosOf(userId)).toEqual([]);
    expect(await undoDates(userId, { id, changeId })).toEqual(outOfDate);
  });

  it("keeps the undo when the same request to remove arrives again", async () => {
    const { userId, id } = await seedTask(allDay);
    const change = { id, changeId: uuidv7() };
    await removeDates(userId, change);

    expect(await removeDates(userId, change)).toEqual({ ok: true });
    expect(await undoDates(userId, change)).toEqual({ ok: true, dates: full(allDay) });
  });

  it("answers out_of_date after a later change of the dates, and keeps the newer ones", async () => {
    const { userId, id } = await seedTask(allDay);
    const [first, second] = [uuidv7(), uuidv7()];
    await removeDates(userId, { id, changeId: first });
    await setDates(userId, { id, ...timed });

    expect(await undoDates(userId, { id, changeId: first })).toEqual(outOfDate);
    expect(await storedDates(userId)).toEqual(full(timed));

    await removeDates(userId, { id, changeId: second });
    expect(await undoDates(userId, { id, changeId: first })).toEqual(outOfDate);
    expect(await undoDates(userId, { id, changeId: second })).toEqual({ ok: true, dates: full(timed) });
  });

  it("answers out_of_date when the task went to another list or to the trash", async () => {
    const { userId, listId, id } = await seedTask(allDay);
    const change = { id, changeId: uuidv7() };
    await removeDates(userId, change);

    await moveTaskToList(userId, { id, listId: await seedList(userId, "a1") });
    expect(await undoDates(userId, change)).toEqual(outOfDate);
    await moveTaskToList(userId, { id, listId });
    await deleteTask(userId, { id });
    expect(await undoDates(userId, change)).toEqual(outOfDate);
    expect(await storedDates(userId)).toEqual(NO_DATES);

    await deleteTaskForGood(userId, { id });
    expect(await undoDates(userId, change)).toEqual(missing);
  });

  it("changes nothing when it fails halfway", async () => {
    const { userId, id } = await seedTask(allDay);
    const change = { id, changeId: uuidv7() };
    await removeDates(userId, change);
    const before = [await rowsOf(userId), await undosOf(userId)];

    for (const run of [() => setDates(userId, { id, ...timed }), () => undoDates(userId, change)]) {
      vi.mocked(deleteUndo).mockRejectedValueOnce(new Error("halfway"));
      await expect(run()).rejects.toThrow("halfway");
      expect([await rowsOf(userId), await undosOf(userId)]).toEqual(before);
    }
  });
});

describe("what is refused", () => {
  const changes = [
    (userId: string, id: string) => setDates(userId, { id, ...allDay }),
    (userId: string, id: string) => removeDates(userId, { id, changeId: uuidv7() }),
    (userId: string, id: string) => undoDates(userId, { id, changeId: uuidv7() }),
  ];

  it("answers not_found for an unknown task and for another user's, and invalid for something that is no id", async () => {
    const [mine, theirs] = await Promise.all([seedTask(), seedTask(allDay)]);
    const before = await rowsOf(theirs.userId);
    for (const change of changes) {
      expect(await change(mine.userId, uuidv7())).toEqual(missing);
      expect(await change(mine.userId, theirs.id)).toEqual(missing);
      expect(await change(mine.userId, "x")).toEqual(invalid("id"));
    }
    expect(await rowsOf(theirs.userId)).toEqual(before);
  });

  it("gives a subtask no dates", async () => {
    const { userId, listId, id } = await seedTask();
    const { sub } = await seedTasks(userId, listId, ["sub"], { parentId: id });

    expect(await setDates(userId, { id: sub, ...allDay })).toEqual(missing);
    expect(await removeDates(userId, { id: sub, changeId: uuidv7() })).toEqual(missing);
  });

  it("does not change a task in the trash", async () => {
    const { userId, id } = await seedTask(allDay);
    await deleteTask(userId, { id });

    expect(await setDates(userId, { id, ...timed })).toEqual(missing);
    expect(await removeDates(userId, { id, changeId: uuidv7() })).toEqual(missing);
    expect(await storedDates(userId)).toEqual(full(allDay));
  });
});

describe("the trash", () => {
  it.each([
    ["all-day", allDay],
    ["timed", timed],
  ])("gives a task back with its dates, by itself and with its list: %s", async (_kind, dates) => {
    const { userId, listId, id } = await seedTask(dates);

    await deleteTask(userId, { id });
    expect(await restoreTask(userId, { id })).toMatchObject({ ok: true, task: { id, ...full(dates) } });
    await deleteList(userId, { id: listId });
    await restoreList(userId, { id: listId });

    expect(await getOpenTasks(userId, { listId })).toMatchObject({ tasks: [{ id, ...full(dates) }] });
  });

  it("deletes a task for good with its undo", async () => {
    const { userId, id } = await seedTask(allDay);
    await removeDates(userId, { id, changeId: uuidv7() });
    await deleteTask(userId, { id });

    expect(await deleteTaskForGood(userId, { id })).toEqual({ ok: true });
    expect(await undosOf(userId)).toEqual([]);
  });
});

/** The owner has a task with dates, and one whose dates were removed. `call` aims at one of them. */
function datesCase<Fn>(call: (fn: Fn, userId: string, ids: { dated: string; removed: string; changeId: string }) => Promise<unknown>) {
  const ids = { dated: "", removed: "", changeId: uuidv7() };
  return {
    seed: async (userId: string) => {
      const listId = await seedList(userId);
      const seeded = await seedTasks(userId, listId, ["Dated", "Removed"], { dueDate: "2031-07-13" });
      Object.assign(ids, { dated: seeded.Dated, removed: seeded.Removed });
      await removeDates(userId, { id: ids.removed, changeId: ids.changeId });
      return { markers: [ids.dated, ids.removed, ids.changeId, "2031-07-13"] };
    },
    call: (fn: Fn, otherUserId: string) => call(fn, otherUserId, ids),
    snapshot: async (userId: string) => ({ tasks: await rowsOf(userId), undos: await undosOf(userId) }),
  };
}

describeIsolation(schedule, {
  setDates: datesCase((fn, userId, { dated }) => fn(userId, { id: dated, dueDate: "2027-01-01" })),
  removeDates: datesCase((fn, userId, { dated }) => fn(userId, { id: dated, changeId: uuidv7() })),
  undoDates: datesCase((fn, userId, { removed, changeId }) => fn(userId, { id: removed, changeId })),
});
