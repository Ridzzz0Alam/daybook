import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { instantToLocal, localToInstant, rangeOfDays } from "@/lib/dates/zoned";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import { isSameTime, movedDates } from "./move";

const ZONE = "Europe/Budapest";

const at = (text: string, timeZone = ZONE) => {
  const [date = "", time = ""] = text.split(" ");
  return localToInstant({ date, time }, timeZone).instant;
};
const timed = (due: string, start?: string, timeZone = ZONE): TaskDates => ({
  ...NO_DATES,
  dueAt: at(due, timeZone),
  startAt: start ? at(start, timeZone) : null,
  timeZone,
});
const text = (dates: TaskDates | null, timeZone = ZONE) => {
  const show = (instant: Date) => Object.values(instantToLocal(instant, timeZone)).join(" ");
  return dates && [dates.startAt, dates.dueAt].flatMap((instant) => (instant ? [show(instant)] : [])).join(" to ");
};
/** Where the clocks are in the minutes of an ordinary day. */
const spot = (day: string, minute: number | null = null) => ({ day, minute });

describe("moving to another day", () => {
  it("moves an all-day task as a whole, by as many days as the pointer", () => {
    const task = { ...NO_DATES, startDate: "2027-03-04", dueDate: "2027-03-06" };
    // Taken on its second day.
    expect(movedDates(task, spot("2027-03-05"), spot("2027-03-31"), ZONE)).toEqual({ ...task, startDate: "2027-03-30", dueDate: "2027-04-01" });
  });

  it("keeps the time on the clock and the length", () => {
    const task = timed("2027-03-26 11:07", "2027-03-26 10:07");
    // The clocks change on 28 March.
    expect(text(movedDates(task, spot("2027-03-26"), spot("2027-03-29"), ZONE))).toBe("2027-03-29 10:07 to 2027-03-29 11:07");
  });

  it("goes past a time that the clocks skip, and stays as long as it was", () => {
    const task = timed("2027-03-27 03:00", "2027-03-27 02:30");
    expect(text(movedDates(task, spot("2027-03-27"), spot("2027-03-28"), ZONE))).toBe("2027-03-28 03:30 to 2027-03-28 04:00");
  });

  it("is in the zone of the user from then on, but not without a move", () => {
    const task = timed("2027-03-04 10:00", undefined, "Asia/Tokyo");
    expect(movedDates(task, spot("2027-03-04"), spot("2027-03-05"), ZONE)?.timeZone).toBe(ZONE);
    expect(movedDates(task, spot("2027-03-04"), spot("2027-03-04"), ZONE)).toEqual(task);
  });

  it("gives nothing but dates, because the rest of the task may have changed since", () => {
    const task = { ...NO_DATES, dueDate: "2027-03-04", title: "Before" };
    expect(movedDates(task, spot("2027-03-04"), spot("2027-03-05"), ZONE)).toEqual({ ...NO_DATES, dueDate: "2027-03-05" });
    expect(movedDates(task, spot("2027-03-04"), spot("2027-03-04"), ZONE)).toEqual({ ...NO_DATES, dueDate: "2027-03-04" });
  });

  it("does not go where no task can be", () => {
    expect(movedDates({ ...NO_DATES, dueDate: "2099-12-31" }, spot("2099-12-30"), spot("2099-12-31"), ZONE)).toBeNull();
  });
});

describe("moving to another time", () => {
  const review = timed("2027-03-04 15:00", "2027-03-04 14:00");
  const move = (minutes: number, day = "2027-03-04") =>
    text(movedDates(review, spot("2027-03-04", 14 * 60 + 20), spot(day, 14 * 60 + 20 + minutes), ZONE));

  it("goes in steps of 15 minutes, by what the pointer moved", () => {
    expect(move(7)).toBe("2027-03-04 14:00 to 2027-03-04 15:00");
    expect(move(8)).toBe("2027-03-04 14:15 to 2027-03-04 15:15");
    expect(move(-22)).toBe("2027-03-04 13:45 to 2027-03-04 14:45");
    expect(move(31, "2027-03-05")).toBe("2027-03-05 14:30 to 2027-03-05 15:30");
  });

  it("begins on the day where it is let go", () => {
    expect(move(-14 * 60 - 20)).toBe("2027-03-04 00:00 to 2027-03-04 01:00");
    expect(move(9 * 60 + 30)).toBe("2027-03-04 23:30 to 2027-03-05 00:30");
    expect(move(9 * 60 + 58)).toBe("2027-03-04 23:45 to 2027-03-05 00:45");
  });

  it("keeps a time between two steps until it moves, and then goes to a step", () => {
    const task = timed("2027-03-04 10:07");
    const by = (minutes: number, day: string) => text(movedDates(task, spot("2027-03-04", 610), spot(day, 610 + minutes), ZONE));
    expect(by(3, "2027-03-05")).toBe("2027-03-05 10:07");
    expect(by(8, "2027-03-04")).toBe("2027-03-04 10:15");
  });

  it("moves a task over midnight that is taken on its second day", () => {
    const deploy = timed("2027-03-06 02:00", "2027-03-05 22:00");
    const by = (minute: number) => text(movedDates(deploy, spot("2027-03-06", 60), spot("2027-03-06", minute), ZONE));
    expect(by(90)).toBe("2027-03-05 22:30 to 2027-03-06 02:30");
    expect(by(240)).toBe("2027-03-06 01:00 to 2027-03-06 05:00");
    // It does not leave the day.
    expect(by(-300)).toBe("2027-03-05 20:15 to 2027-03-06 00:15");
  });

  it("reaches every step on its second day, also if it is short", () => {
    const by = (start: string, due: string, minute: number) =>
      text(movedDates(timed(due, start), spot("2027-03-06", 2), spot("2027-03-06", minute), ZONE));
    expect(by("2027-03-05 23:55", "2027-03-06 00:05", 10)).toBe("2027-03-06 00:00 to 2027-03-06 00:10");
    expect(by("2027-03-05 23:50", "2027-03-06 00:10", -20)).toBe("2027-03-05 23:45 to 2027-03-06 00:05");
  });

  it("goes by the hours of the day itself when the clocks change", () => {
    const task = timed("2027-03-27 10:00");
    // 28 March has 23 hours: 10:00 is 540 minutes after midnight.
    expect(text(movedDates(task, spot("2027-03-27", 600), spot("2027-03-28", 540), ZONE))).toBe("2027-03-28 10:00");
    expect(text(movedDates(task, spot("2027-03-27", 600), spot("2027-03-28", 600), ZONE))).toBe("2027-03-28 11:00");
    // 31 October has 25: 02:30 is there twice, and both can be reached.
    const first = movedDates(task, spot("2027-03-27", 600), spot("2027-10-31", 150), ZONE)?.dueAt;
    const second = movedDates(task, spot("2027-03-27", 600), spot("2027-10-31", 210), ZONE)?.dueAt;
    expect([first, second].map((instant) => instant?.toISOString())).toEqual(["2027-10-31T00:30:00.000Z", "2027-10-31T01:30:00.000Z"]);
    expect(movedDates({ ...task, dueAt: second ?? null }, spot("2027-10-31", 215), spot("2027-10-31", 215), ZONE)?.dueAt).toEqual(second);
  });

  it("always keeps the length, and begins on the day of the pointer", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("Europe/Budapest", "America/Santiago", "Australia/Lord_Howe", "Asia/Kathmandu"),
        fc.integer({ min: 0, max: 364 }),
        fc.integer({ min: 0, max: 364 }),
        fc.integer({ min: 0, max: 22 * 60 }),
        fc.integer({ min: 0, max: 22 * 60 }),
        fc.integer({ min: 0, max: 300 }),
        (timeZone, fromDay, toDay, fromMinute, minute, length) => {
          const [from, to] = [addDays("2027-01-01", fromDay), addDays("2027-01-01", toDay)];
          const startAt = new Date(rangeOfDays(from, from, timeZone).start.getTime() + fromMinute * 60_000);
          const task = { ...NO_DATES, startAt, dueAt: new Date(startAt.getTime() + length * 60_000), timeZone };
          const moved = movedDates(task, { day: from, minute: fromMinute }, { day: to, minute }, timeZone);
          expect((moved?.dueAt?.getTime() ?? 0) - (moved?.startAt?.getTime() ?? 0)).toBe(length * 60_000);
          expect(instantToLocal(moved?.startAt ?? new Date(0), timeZone).date).toBe(to);
        },
      ),
    );
  });
});

describe("the same time", () => {
  it("is about when a task is, not about the zone", () => {
    const task = timed("2027-03-04 10:00");
    expect(isSameTime(task, { ...task, timeZone: "UTC" })).toBe(true);
    expect(isSameTime(task, timed("2027-03-04 10:15"))).toBe(false);
    expect(isSameTime({ ...NO_DATES, dueDate: "2027-03-04" }, { ...NO_DATES, dueDate: "2027-03-05" })).toBe(false);
  });
});
