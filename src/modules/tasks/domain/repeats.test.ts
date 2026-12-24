import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/dates/local-date";
import { firstOccurrenceFrom } from "@/modules/recurrence/domain/occurrences";
import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { repeats } from "@/test/repeat-rules";
import { allDay, BUDAPEST, moved, on, over, series } from "./repeat-test-data";
import { findOccurrence, moveOn, type TouchedOccurrence, withOver } from "./repeats";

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
    const last = series("FREQ=DAILY", { startsOn: "2099-12-01", repeatsFrom: "2099-12-31" });
    expect(moveOn(last, "2099-12-31", "completed", { date: "2099-12-31", timeZone: BUDAPEST }).next).toBeNull();
  });

  it("goes only forward, never to one that is over, for random rules", () => {
    const steps = fc.array(fc.record({ late: fc.integer({ min: -3, max: 40 }), ahead: fc.integer({ min: 1, max: 30 }) }), { maxLength: 8 });
    fc.assert(
      fc.property(repeats, steps, (repeat, all) => {
        // `startOfRepeat` refuses a rule that ends before it starts.
        fc.pre(firstOccurrenceFrom(repeat, repeat.startsOn) !== null);
        const stored = { rule: writeRule(repeat.rule), startsOn: repeat.startsOn, repeatsFrom: repeat.startsOn };
        let state = series(stored.rule, stored);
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
