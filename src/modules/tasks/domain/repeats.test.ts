import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { firstOccurrenceFrom } from "@/modules/recurrence/domain/occurrences";
import { parseRule, writeRule } from "@/modules/recurrence/domain/rule-text";
import { describeInMachineZones } from "@/test/machine-zones";
import { repeats } from "@/test/repeat-rules";
import { findOccurrence, moveOn, seriesOf, startOfRepeat, type StoredRepeat, type TouchedOccurrence, withOver } from "./repeats";
import { NO_DATES, type TaskDates, wrongDateFields } from "./schedule";

const BUDAPEST = "Europe/Budapest";
const dates = (change: Partial<TaskDates>): TaskDates => ({ ...NO_DATES, ...change });
const allDay = (dueDate: string) => dates({ dueDate });
const timed = (dueAt: string, startAt?: string, timeZone = BUDAPEST) =>
  dates({ dueAt: new Date(dueAt), startAt: startAt ? new Date(startAt) : null, timeZone });

const moved = (originalDate: string, to: string | TaskDates): TouchedOccurrence => ({
  ...(typeof to === "string" ? allDay(to) : to),
  originalDate,
  state: "moved",
});
const over = (originalDate: string, state: "skipped" | "completed" = "completed"): TouchedOccurrence => ({
  ...NO_DATES,
  originalDate,
  state,
});

/** All dates in these tests are in March 2027, which begins on a Monday. */
const on = (day: number) => `2027-03-${String(day).padStart(2, "0")}`;

function series(rule: string, change: Partial<StoredRepeat> = {}, row: TaskDates = allDay(on(1))) {
  const stored = { rule, startsOn: on(1), clockTime: null, repeatsFrom: on(1), occurrenceDate: on(1), touched: [], ...change };
  return seriesOf(stored, row);
}

const ruleOf = (text: string) => {
  const parsed = parseRule(text);
  if (!parsed.ok) throw new Error(`Refused: ${text}`);
  return parsed.rule;
};

type Case = {
  what: string;
  rule: string;
  from?: number;
  touched?: TouchedOccurrence[];
  /** The original date of the current occurrence, which is completed on the day `today`. */
  done: number;
  today: number;
  /** The original date of the next one, and its date if that is another. */
  next: number | [original: number, date: number] | null;
  repeatsFrom?: number;
  left?: TouchedOccurrence[];
};

describe("what happens next", () => {
  it.each<Case>([
    { what: "on its day, the next one", rule: "FREQ=DAILY", done: 1, today: 1, next: 2, repeatsFrom: 2 },
    { what: "three days late, today", rule: "FREQ=DAILY", done: 2, today: 5, next: 5, repeatsFrom: 5 },
    { what: "early, the one after it", rule: "FREQ=DAILY", from: 5, done: 5, today: 3, next: 6, repeatsFrom: 6 },
    { what: "weekly and late, not before today", rule: "FREQ=WEEKLY", done: 1, today: 16, next: 22, repeatsFrom: 22 },
    { what: "nothing after the last of a count", rule: "FREQ=DAILY;COUNT=2", from: 2, done: 2, today: 2, next: null },
    { what: "nothing after the last day", rule: "FREQ=DAILY;UNTIL=20270302", from: 2, done: 2, today: 2, next: null },
    { what: "nothing when the rest was missed", rule: "FREQ=DAILY;COUNT=5", done: 1, today: 6, next: null },
    {
      what: "past one that was skipped and one that was completed ahead",
      rule: "FREQ=DAILY",
      touched: [over(on(2), "skipped"), over(on(3))],
      done: 1,
      today: 1,
      next: 4,
      repeatsFrom: 4,
    },
    {
      what: "one completed ahead is kept while an earlier one is open",
      rule: "FREQ=DAILY",
      touched: [over(on(3))],
      done: 1,
      today: 1,
      next: 2,
      repeatsFrom: 2,
      left: [over(on(3))],
    },
    { what: "nothing when the rest was completed ahead", rule: "FREQ=DAILY;COUNT=2", touched: [over(on(2))], done: 1, today: 1, next: null },
    {
      what: "one that was moved a little, on its new date",
      rule: "FREQ=WEEKLY",
      touched: [moved(on(8), on(10))],
      done: 1,
      today: 1,
      next: [8, 10],
      repeatsFrom: 15,
      left: [moved(on(8), on(10))],
    },
    {
      what: "one that was moved behind a later one waits for it",
      rule: "FREQ=WEEKLY",
      touched: [moved(on(8), on(17))],
      done: 1,
      today: 1,
      next: 15,
      repeatsFrom: 15,
      left: [moved(on(8), on(17))],
    },
    {
      what: "and then it is next, although the rule is past it",
      rule: "FREQ=WEEKLY",
      from: 15,
      touched: [moved(on(8), on(17))],
      done: 15,
      today: 15,
      next: [8, 17],
      repeatsFrom: 22,
      left: [moved(on(8), on(17))],
    },
    {
      what: "completing that one goes on with the rule",
      rule: "FREQ=WEEKLY",
      from: 22,
      touched: [moved(on(8), on(17))],
      done: 8,
      today: 17,
      next: 22,
      repeatsFrom: 22,
    },
    {
      what: "one that was moved before earlier ones comes first",
      rule: "FREQ=WEEKLY",
      touched: [moved(on(15), on(3))],
      done: 1,
      today: 1,
      next: [15, 3],
      repeatsFrom: 8,
      left: [moved(on(15), on(3))],
    },
    {
      what: "completing that one leaves a record, or it would come back",
      rule: "FREQ=WEEKLY",
      from: 8,
      touched: [moved(on(15), on(3))],
      done: 15,
      today: 3,
      next: 8,
      repeatsFrom: 8,
      left: [over(on(15))],
    },
    {
      what: "one that was moved forward and missed there does not come back either",
      rule: "FREQ=WEEKLY",
      touched: [moved(on(15), on(3))],
      done: 1,
      today: 4,
      next: 8,
      repeatsFrom: 8,
      left: [over(on(15), "skipped")],
    },
    {
      what: "one that was moved and missed is gone",
      rule: "FREQ=WEEKLY",
      touched: [moved(on(8), on(10))],
      done: 1,
      today: 11,
      next: 15,
      repeatsFrom: 15,
    },
    {
      what: "one that was moved to today still counts",
      rule: "FREQ=WEEKLY",
      touched: [moved(on(8), on(10))],
      done: 1,
      today: 10,
      next: [8, 10],
      repeatsFrom: 15,
      left: [moved(on(8), on(10))],
    },
    {
      what: "two on one day, in the order of the rule",
      rule: "FREQ=DAILY",
      touched: [moved(on(3), on(2))],
      done: 1,
      today: 1,
      next: 2,
      repeatsFrom: 2,
      left: [moved(on(3), on(2))],
    },
    {
      what: "the last one was moved past the end of the rule",
      rule: "FREQ=DAILY;COUNT=2",
      touched: [moved(on(2), on(20))],
      done: 1,
      today: 1,
      next: [2, 20],
      left: [moved(on(2), on(20))],
    },
    {
      what: "a moved one is completed, and nothing is left",
      rule: "FREQ=DAILY;COUNT=2",
      from: 3,
      touched: [moved(on(2), on(20))],
      done: 2,
      today: 20,
      next: null,
    },
  ])("$what", ({ rule, from = 1, touched = [], done, today, next, repeatsFrom, left = [] }) => {
    const before = series(rule, { repeatsFrom: on(from), touched });

    const result = moveOn(before, on(done), "completed", { date: on(today), timeZone: BUDAPEST });

    const [original, date] = Array.isArray(next) ? next : [next, next];
    expect(result.next).toEqual(original && date ? { originalDate: on(original), dates: allDay(on(date)) } : null);
    if (repeatsFrom) expect(result.repeatsFrom).toBe(on(repeatsFrom));
    if (next) expect(result.touched).toEqual(left);
    // Trying again finds it over, whatever happened to its record.
    expect(findOccurrence({ ...before, ...result }, on(done))).toBe("over");
  });

  it("skips in the same way", () => {
    const before = series("FREQ=WEEKLY", { repeatsFrom: on(8), touched: [moved(on(15), on(3))] });
    const result = moveOn(before, on(15), "skipped", { date: on(3), timeZone: BUDAPEST });
    expect(result).toMatchObject({ next: { originalDate: on(8) }, touched: [over(on(15), "skipped")] });
  });

  it("stops at the end of 2099", () => {
    const row = allDay("2099-12-31");
    const last = series("FREQ=DAILY", { startsOn: "2099-12-01", repeatsFrom: "2099-12-31" }, row);
    expect(moveOn(last, "2099-12-31", "completed", { date: "2099-12-31", timeZone: BUDAPEST }).next).toBeNull();
  });

  it("goes only forward, never to one that is over, for random rules", () => {
    const steps = fc.array(fc.record({ late: fc.integer({ min: -3, max: 40 }), ahead: fc.integer({ min: 1, max: 30 }) }), { maxLength: 8 });
    fc.assert(
      fc.property(repeats, steps, (repeat, all) => {
        // `startOfRepeat` refuses a rule that ends before it starts.
        fc.pre(firstOccurrenceFrom(repeat, repeat.startsOn) !== null);
        const stored = { rule: writeRule(repeat.rule), startsOn: repeat.startsOn, repeatsFrom: repeat.startsOn };
        let state = series(stored.rule, stored, allDay(repeat.startsOn));
        let current = repeat.startsOn;
        const done = new Set<string>();
        for (const { late, ahead } of all) {
          const later = firstOccurrenceFrom(repeat, addDays(current, ahead));
          if (later && typeof findOccurrence(state, later) === "object") {
            state = { ...state, touched: withOver(state, later, "completed") };
            done.add(later);
          }
          const today = addDays(current, late);
          const result = moveOn(state, current, "completed", { date: today, timeZone: BUDAPEST });
          done.add(current);
          state = { ...state, ...result };
          for (const each of done) expect(findOccurrence(state, each)).toBe("over");
          if (!result.next) return;
          expect(result.next.originalDate > current && result.next.originalDate >= today).toBe(true);
          expect(findOccurrence(state, result.next.originalDate)).toEqual(result.next);
          current = result.next.originalDate;
        }
      }),
    );
  });
});

describeInMachineZones("the next date of a timed task", () => {
  const next = (row: TaskDates, clockTime: string, date: string, today = { date, timeZone: BUDAPEST }) =>
    moveOn(series("FREQ=DAILY", { startsOn: date, repeatsFrom: date, clockTime }, row), date, "completed", today).next?.dates;

  it("keeps its clock time when the clocks change, and its start on the day before", () => {
    const row = timed("2027-03-27T08:00:00Z", "2027-03-26T19:30:00Z");
    expect(next(row, "09:00", "2027-03-27")).toEqual(timed("2027-03-28T07:00:00Z", "2027-03-27T19:30:00Z"));
  });

  it("goes back to its own time after a day on which that time is skipped", () => {
    const inGap = next(timed("2027-03-27T01:30:00Z"), "02:30", "2027-03-27");
    expect(inGap).toEqual(timed("2027-03-28T01:30:00Z"));
    expect(inGap && next(inGap, "02:30", "2027-03-28")).toEqual(timed("2027-03-29T00:30:00Z"));
  });

  it("never starts after it is due, also when only the start is in the gap", () => {
    const row = timed("2027-03-27T02:00:00Z", "2027-03-27T01:30:00Z");
    const result = next(row, "03:00", "2027-03-27");
    expect(result).toEqual(timed("2027-03-28T01:00:00Z", "2027-03-28T01:00:00Z"));
    expect(result && wrongDateFields(result)).toEqual([]);
  });

  it.each([
    // 23:00 on 1 March in Los Angeles is 2 March in Auckland, and 09:00 on 2 March in Auckland is 1 March in Los Angeles.
    ["America/Los_Angeles", "23:00", "2027-03-02T07:00:00Z", "Pacific/Auckland", on(3), "2027-03-03T07:00:00Z"],
    ["Pacific/Auckland", "09:00", "2027-02-28T20:00:00Z", "America/Los_Angeles", on(2), "2027-03-02T20:00:00Z"],
  ])("counts today in the zone of the user: a task in %s at %s", (zone, clock, due, userZone, today, expected) => {
    const result = next(timed(due, undefined, zone), clock, on(1), { date: today, timeZone: userZone });
    expect(result).toEqual(timed(expected, undefined, zone));
  });

  it("puts a moved occurrence at the same day before or after the others by its time", () => {
    const row = timed("2027-03-01T08:00:00Z");
    const nextWith = (movedTo: string) =>
      moveOn(
        series("FREQ=DAILY", { clockTime: "09:00", touched: [moved(on(5), timed(movedTo))] }, row),
        on(1),
        "completed",
        { date: on(1), timeZone: BUDAPEST },
      ).next?.originalDate;
    expect(nextWith("2027-03-02T07:00:00Z")).toBe(on(5));
    expect(nextWith("2027-03-02T09:00:00Z")).toBe(on(2));
  });
});

describe("findOccurrence and withOver", () => {
  const some = series("FREQ=WEEKLY", {
    repeatsFrom: on(8),
    touched: [moved(on(1), on(12)), over(on(15)), over(on(22), "skipped")],
  });

  it("tells open, over and unknown occurrences apart", () => {
    expect(findOccurrence(some, on(1))).toEqual({ originalDate: on(1), dates: allDay(on(12)) });
    expect(findOccurrence(some, on(8))).toEqual({ originalDate: on(8), dates: allDay(on(8)) });
    expect(findOccurrence(some, on(15))).toBe("over");
    expect(findOccurrence(some, on(22))).toBe("over");
    expect(findOccurrence({ ...some, touched: [] }, on(1))).toBe("over");
    // The new date of a moved one does not identify it.
    expect(findOccurrence(some, on(12))).toBe("unknown");
    expect(findOccurrence(some, "2027-02-22")).toBe("unknown");
  });

  it("replaces the record of one that was moved", () => {
    expect(withOver(some, on(1), "skipped")).toEqual([over(on(15)), over(on(22), "skipped"), over(on(1), "skipped")]);
  });
});

describeInMachineZones("startOfRepeat", () => {
  it("keeps dates that fit", () => {
    const row = timed("2027-03-05T16:00:00Z", "2027-03-05T15:00:00Z");
    expect(startOfRepeat(ruleOf("FREQ=WEEKLY"), row)).toEqual({ startsOn: on(5), clockTime: "17:00", dates: row });
  });

  it("moves the due date to the first one that fits, and the start with it", () => {
    const row = dates({ startDate: on(1), dueDate: on(3) });
    expect(startOfRepeat(ruleOf("FREQ=WEEKLY;BYDAY=MO"), row)).toEqual({
      startsOn: on(8),
      clockTime: null,
      dates: dates({ startDate: on(6), dueDate: on(8) }),
    });
    expect(startOfRepeat(ruleOf("FREQ=MONTHLY;BYMONTHDAY=-1"), timed("2027-03-05T16:00:00Z"))).toEqual({
      startsOn: on(31),
      clockTime: "17:00",
      dates: timed("2027-03-31T15:00:00Z"),
    });
  });

  it("refuses a task without a date, and a rule that ends before it starts", () => {
    expect(startOfRepeat(ruleOf("FREQ=DAILY"), NO_DATES)).toBeNull();
    expect(startOfRepeat(ruleOf("FREQ=WEEKLY;BYDAY=MO;UNTIL=20270307"), allDay(on(3)))).toBeNull();
  });
});
