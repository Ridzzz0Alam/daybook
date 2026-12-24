import { describe, expect, it } from "vitest";
import { localToInstant } from "@/lib/dates/zoned";
import { describeInMachineZones } from "@/test/machine-zones";
import { dayRangeSchema, daysOf, isOnDays, isOverdue, overdueTasks, tasksByDay } from "./calendar";
import { NO_DATES, type TaskDates } from "./schedule";

const BUDAPEST = "Europe/Budapest";

const at = (text: string, timeZone = BUDAPEST) => {
  const [date = "", time = ""] = text.split(" ");
  return localToInstant({ date, time }, timeZone).instant;
};

const task = (id: string, dates: Partial<TaskDates>, completedAt: Date | null = null) => ({
  ...NO_DATES,
  ...dates,
  id,
  completedAt,
});
const allDay = (id: string, dueDate: string, startDate: string | null = null) => task(id, { dueDate, startDate });
const timed = (id: string, due: string, start?: string) =>
  task(id, { dueAt: at(due), startAt: start ? at(start) : null, timeZone: BUDAPEST });

/** "2027-03-04: a b" for each day. */
const show = (days: { day: string; tasks: { id: string }[] }[]) =>
  days.map(({ day, tasks }) => `${day}: ${tasks.map(({ id }) => id).join(" ")}`);

const march = { from: "2027-03-01", to: "2027-03-30" };

describeInMachineZones("the days of a task", () => {
  it("are those from its start to its due date, in the zone of the user", () => {
    expect(daysOf(task("a", {}), BUDAPEST)).toBeNull();
    expect(daysOf(allDay("a", "2027-03-05"), "Pacific/Auckland")).toEqual({ from: "2027-03-05", to: "2027-03-05" });
    expect(daysOf(allDay("a", "2027-03-05", "2027-03-03"), BUDAPEST)).toEqual({ from: "2027-03-03", to: "2027-03-05" });
    const night = timed("a", "2027-03-05 02:00", "2027-03-04 22:00");
    expect(daysOf(night, BUDAPEST)).toEqual({ from: "2027-03-04", to: "2027-03-05" });
    expect(daysOf(night, "America/New_York")).toEqual({ from: "2027-03-04", to: "2027-03-04" });
    expect(daysOf(night, "Pacific/Auckland")).toEqual({ from: "2027-03-05", to: "2027-03-05" });
  });

  it("end with the day before when a task with a start is due as a day begins", () => {
    const evening = timed("evening", "2027-03-05 00:00", "2027-03-04 22:00");
    expect(daysOf(evening, BUDAPEST)).toEqual({ from: "2027-03-04", to: "2027-03-04" });
    expect(daysOf(evening, "Europe/Helsinki")).toEqual({ from: "2027-03-04", to: "2027-03-05" });
    expect(daysOf(timed("a", "2027-03-05 00:00", "2027-03-02 10:00"), BUDAPEST)).toEqual({
      from: "2027-03-02",
      to: "2027-03-04",
    });
    // Without a start, or with one at the same time, it is on the day that begins.
    for (const point of [timed("a", "2027-03-05 00:00"), timed("a", "2027-03-05 00:00", "2027-03-05 00:00")]) {
      expect(daysOf(point, BUDAPEST)).toEqual({ from: "2027-03-05", to: "2027-03-05" });
    }
    // In Santiago this day begins at 01:00.
    const santiago = "America/Santiago";
    const party = { dueAt: at("2027-09-05 01:00", santiago), startAt: at("2027-09-04 20:00", santiago), timeZone: santiago };
    expect(daysOf(task("a", party), santiago)).toEqual({ from: "2027-09-04", to: "2027-09-04" });
  });

  it("overlap a range at both of its ends", () => {
    const range = { from: "2027-03-05", to: "2027-03-06" };
    const isOn = (...dates: [string, string?]) => isOnDays(allDay("a", ...dates), range, BUDAPEST);
    expect(isOn("2027-03-04")).toBe(false);
    expect(isOn("2027-03-05")).toBe(true);
    expect(isOn("2027-03-06")).toBe(true);
    expect(isOn("2027-03-07")).toBe(false);
    expect(isOn("2027-03-20", "2027-03-06")).toBe(true);
    expect(isOn("2027-03-20", "2027-03-01")).toBe(true);
    expect(isOn("2027-03-20", "2027-03-07")).toBe(false);
    expect(isOnDays(task("a", {}), range, BUDAPEST)).toBe(false);
  });

  it("keep a timed task on its own day when the clocks change", () => {
    const tasks = [
      timed("first", "2027-03-28 00:00"),
      timed("skipped", "2027-03-28 02:30"),
      timed("last", "2027-03-28 23:59"),
      timed("next", "2027-03-29 00:00"),
      task("twice", { dueAt: new Date("2027-10-31T00:30:00Z"), timeZone: BUDAPEST }),
      task("again", { dueAt: new Date("2027-10-31T01:30:00Z"), timeZone: BUDAPEST }),
    ];
    expect(show(tasksByDay(tasks, { from: "2027-03-28", to: "2027-12-31" }, BUDAPEST))).toEqual([
      "2027-03-28: first skipped last",
      "2027-03-29: next",
      "2027-10-31: twice again",
    ]);
  });

  it("have a day without a midnight once", () => {
    const santiago = "America/Santiago";
    const tasks = [
      task("late", { dueAt: at("2027-09-04 23:59", santiago), timeZone: santiago }),
      task("early", { dueAt: at("2027-09-05 00:00", santiago), timeZone: santiago }),
    ];
    expect(show(tasksByDay(tasks, { from: "2027-09-04", to: "2027-09-06" }, santiago))).toEqual([
      "2027-09-04: late",
      "2027-09-05: early",
    ]);
  });
});

describe("tasks by day", () => {
  it("leave empty days out, and show a longer task on each of its days in the range", () => {
    const tasks = [allDay("trip", "2027-04-02", "2027-03-29"), allDay("rent", "2027-03-01"), allDay("old", "2027-02-28")];
    expect(show(tasksByDay(tasks, march, BUDAPEST))).toEqual([
      "2027-03-01: rent",
      "2027-03-29: trip",
      "2027-03-30: trip",
    ]);
  });

  it("have all-day tasks first, the longer ones by their start, and then the others by time and id", () => {
    const tasks = [
      timed("g", "2027-03-05 11:00", "2027-03-05 09:00"),
      timed("f", "2027-03-05 09:00"),
      timed("e", "2027-03-05 09:00"),
      timed("h", "2027-03-06 10:00", "2027-03-04 10:00"),
      timed("d", "2027-03-05 01:00", "2027-03-04 23:00"),
      allDay("c", "2027-03-05"),
      allDay("b", "2027-03-05", "2027-03-05"),
      allDay("a", "2027-03-07", "2027-03-05"),
      allDay("z", "2027-03-05", "2027-03-01"),
    ];
    const expected = ["2027-03-05: z a b c d h e f g"];
    const range = { from: "2027-03-05", to: "2027-03-05" };
    expect(show(tasksByDay(tasks, range, BUDAPEST))).toEqual(expected);
    expect(show(tasksByDay(tasks.toReversed(), range, BUDAPEST))).toEqual(expected);
  });
});

describe("overdue", () => {
  const now = at("2027-03-04 12:00");
  const clock = { now, timeZone: BUDAPEST };

  it("is an open task whose day has ended, or whose minute has come", () => {
    expect(isOverdue(allDay("a", "2027-03-03"), clock)).toBe(true);
    expect(isOverdue(allDay("a", "2027-03-04"), clock)).toBe(false);
    expect(isOverdue(timed("a", "2027-03-04 12:00"), clock)).toBe(true);
    expect(isOverdue(timed("a", "2027-03-04 12:01"), clock)).toBe(false);
    expect(isOverdue(task("a", {}), clock)).toBe(false);
    expect(isOverdue(task("a", { dueDate: "2027-03-01" }, now), clock)).toBe(false);
    // It is 5 March already in Auckland.
    expect(isOverdue(allDay("a", "2027-03-04"), { now, timeZone: "Pacific/Auckland" })).toBe(true);
  });

  it("starts with the oldest, and keeps one order for equal dates", () => {
    const tasks = [
      timed("e", "2027-03-04 09:00"),
      timed("d", "2027-03-03 09:00"),
      allDay("c", "2027-03-03"),
      allDay("b", "2027-03-03"),
      allDay("a", "2027-03-04"),
      allDay("z", "2027-02-01"),
    ];
    expect(overdueTasks(tasks, clock).map(({ id }) => id)).toEqual(["z", "b", "c", "d", "e"]);
  });
});

describe("a range of days", () => {
  const wrong = (input: unknown) => {
    const parsed = dayRangeSchema.safeParse(input);
    return parsed.success ? [] : [...new Set(parsed.error.issues.map(({ path }) => path[0]))];
  };

  it("has at most 366 days, and all of them exist", () => {
    expect(wrong({ from: "2028-01-01", to: "2028-01-01" })).toEqual([]);
    expect(wrong({ from: "2028-01-01", to: "2028-12-31" })).toEqual([]);
    expect(wrong({ from: "2027-01-01", to: "2028-01-01" })).toEqual([]);
    expect(wrong({ from: "2027-01-01", to: "2028-01-02" })).toEqual(["to"]);
    expect(wrong({ from: "2027-03-05", to: "2027-03-04" })).toEqual(["to"]);
    expect(wrong({ from: "2027-02-30", to: "2027-03-04" })).toEqual(["from"]);
    expect(wrong({ from: "2099-12-31", to: "2100-01-01" })).toEqual(["to"]);
    expect(wrong({ from: null })).toEqual(["from", "to"]);
  });
});
