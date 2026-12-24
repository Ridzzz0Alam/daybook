import { describe, expect, it } from "vitest";
import type { LocalDate } from "@/lib/dates/local-date";
import { countLostMoves, endBefore, moveOnly, startAgain } from "./change-repeats";
import { allDay, BUDAPEST, dates, moved, on, over, ruleOf, stored, timed } from "./repeat-test-data";
import { findOccurrence, type Occurrence, seriesOf, type StoredRepeat, type TouchedOccurrence } from "./repeats";
import type { TaskDates } from "./schedule";

const today = (day: number) => ({ date: on(day), timeZone: BUDAPEST });

function open(repeat: StoredRepeat, originalDate: LocalDate): Occurrence {
  const found = findOccurrence(seriesOf(repeat), originalDate);
  if (typeof found === "string") throw new Error(`${originalDate} is ${found}`);
  return found;
}

/** The days in March 2027 that are open, by original date. */
const openDays = (repeat: StoredRepeat) =>
  Array.from({ length: 31 }, (_, index) => index + 1).filter(
    (day) => typeof findOccurrence(seriesOf(repeat), on(day)) === "object",
  );

describe("moving only one occurrence", () => {
  type Case = {
    what: string;
    rule?: string;
    current?: number;
    from?: number;
    touched?: TouchedOccurrence[];
    move: [original: number, to: number];
    today?: number;
    /** The original date and the date of the current one afterwards. */
    then: [original: number, date: number];
    repeatsFrom?: number;
    left: TouchedOccurrence[];
  };
  it.each<Case>([
    { what: "the current one, a little", move: [1, 3], then: [1, 3], left: [moved(on(1), on(3))] },
    { what: "a later one", move: [15, 16], then: [1, 1], left: [moved(on(15), on(16))] },
    { what: "a later one before the current one", current: 8, move: [15, 3], then: [15, 3], left: [moved(on(15), on(3))] },
    { what: "the current one behind the next", move: [1, 10], then: [8, 8], repeatsFrom: 8, left: [moved(on(1), on(10))] },
    { what: "one again", touched: [moved(on(1), on(3))], move: [1, 4], then: [1, 4], left: [moved(on(1), on(4))] },
    { what: "one back to its own date", touched: [moved(on(1), on(3))], move: [1, 1], then: [1, 1], left: [] },
    {
      what: "one back to its own date, which the rule is past",
      current: 1,
      from: 8,
      touched: [moved(on(1), on(3))],
      move: [1, 1],
      then: [1, 1],
      repeatsFrom: 8,
      left: [moved(on(1), on(1))],
    },
    {
      what: "a late one past missed ones, which are gone",
      rule: "FREQ=DAILY",
      move: [1, 6],
      today: 4,
      then: [4, 4],
      repeatsFrom: 4,
      left: [moved(on(1), on(6))],
    },
    {
      what: "a late one to another day that has passed",
      rule: "FREQ=DAILY",
      move: [1, 3],
      today: 5,
      then: [1, 3],
      repeatsFrom: 5,
      left: [moved(on(1), on(3))],
    },
    { what: "the last one", rule: "FREQ=DAILY;COUNT=1", move: [1, 20], then: [1, 20], left: [moved(on(1), on(20))] },
  ])("$what", ({ rule = "FREQ=WEEKLY", current = 1, from = current, touched = [], move, today: day = 1, then, repeatsFrom, left }) => {
    const before = stored(rule, { repeatsFrom: on(from), occurrenceDate: on(current), touched });
    const after = moveOnly(before, on(move[0]), allDay(on(move[1])), today(day));

    expect(after).toEqual({
      repeat: {
        ...before,
        occurrenceDate: on(then[0]),
        repeatsFrom: on(repeatsFrom ?? from),
        touched: left,
      },
      dates: allDay(on(then[1])),
    });
    expect(moveOnly(after.repeat, on(move[0]), allDay(on(move[1])), today(day))).toEqual(after);
  });
});

describe("splitting at a later occurrence", () => {
  type Case = {
    what: string;
    rule: string;
    touched?: TouchedOccurrence[];
    completed?: number[];
    from: number;
    to?: number;
    newRule?: string;
    lost?: number;
    old: { rule: string; open: number[] };
    next: { rule: string; startsOn: number; open: number[]; current?: number };
  };
  it.each<Case>([
    {
      what: "without an end",
      rule: "FREQ=WEEKLY",
      from: 15,
      old: { rule: "FREQ=WEEKLY;UNTIL=20270314", open: [1, 8] },
      next: { rule: "FREQ=WEEKLY", startsOn: 15, open: [15, 22, 29] },
    },
    {
      what: "with a last day, which stays",
      rule: "FREQ=WEEKLY;UNTIL=20270322",
      from: 15,
      to: 16,
      old: { rule: "FREQ=WEEKLY;UNTIL=20270314", open: [1, 8] },
      next: { rule: "FREQ=WEEKLY;UNTIL=20270322", startsOn: 16, open: [16] },
    },
    {
      what: "with a number of times, of which the rest is left",
      rule: "FREQ=DAILY;COUNT=10",
      from: 4,
      old: { rule: "FREQ=DAILY;UNTIL=20270303", open: [1, 2, 3] },
      next: { rule: "FREQ=DAILY;COUNT=7", startsOn: 4, open: [4, 5, 6, 7, 8, 9, 10] },
    },
    {
      what: "at the last of a number of times",
      rule: "FREQ=DAILY;COUNT=4",
      from: 4,
      to: 6,
      old: { rule: "FREQ=DAILY;UNTIL=20270303", open: [1, 2, 3] },
      next: { rule: "FREQ=DAILY;COUNT=1", startsOn: 6, open: [6] },
    },
    {
      what: "skipped and completed ones count as times, and do not come back",
      rule: "FREQ=DAILY;COUNT=8",
      touched: [over(on(2), "skipped"), over(on(5)), over(on(6), "skipped")],
      from: 4,
      old: { rule: "FREQ=DAILY;UNTIL=20270303", open: [1, 3] },
      next: { rule: "FREQ=DAILY;COUNT=5", startsOn: 4, open: [4, 7, 8] },
    },
    {
      what: "with a new rule, taken as it is, on the first date that fits",
      rule: "FREQ=DAILY;COUNT=10",
      from: 4,
      newRule: "FREQ=WEEKLY;BYDAY=MO;COUNT=2",
      old: { rule: "FREQ=DAILY;UNTIL=20270303", open: [1, 2, 3] },
      next: { rule: "FREQ=WEEKLY;BYDAY=MO;COUNT=2", startsOn: 8, open: [8, 15] },
    },
    {
      what: "a later one that was moved is as the rule says again",
      rule: "FREQ=WEEKLY",
      touched: [moved(on(8), on(9)), moved(on(22), on(24))],
      from: 15,
      lost: 1,
      old: { rule: "FREQ=WEEKLY;UNTIL=20270314", open: [1, 8] },
      next: { rule: "FREQ=WEEKLY", startsOn: 15, open: [15, 22, 29] },
    },
    {
      what: "an earlier one that was moved behind it stays with the old task",
      rule: "FREQ=WEEKLY",
      touched: [moved(on(8), on(24))],
      from: 15,
      old: { rule: "FREQ=WEEKLY;UNTIL=20270314", open: [1, 8] },
      next: { rule: "FREQ=WEEKLY", startsOn: 15, open: [15, 22, 29] },
    },
    {
      what: "a later one that was moved before it stays there too, and is not made twice",
      rule: "FREQ=WEEKLY",
      touched: [moved(on(22), on(10))],
      from: 15,
      old: { rule: "FREQ=WEEKLY;UNTIL=20270314", open: [1, 8, 22] },
      next: { rule: "FREQ=WEEKLY", startsOn: 15, open: [15, 29] },
    },
    {
      what: "at one that was moved behind others, which stay with the old task",
      rule: "FREQ=WEEKLY;COUNT=5",
      touched: [moved(on(8), on(17))],
      from: 8,
      to: 18,
      old: { rule: "FREQ=WEEKLY;UNTIL=20270321", open: [1, 15] },
      next: { rule: "FREQ=WEEKLY;COUNT=3", startsOn: 18, open: [18, 25] },
    },
    {
      what: "at one that was moved before others, which go with it",
      rule: "FREQ=WEEKLY;COUNT=5",
      touched: [moved(on(22), on(10))],
      from: 22,
      to: 11,
      old: { rule: "FREQ=WEEKLY;UNTIL=20270314", open: [1, 8] },
      next: { rule: "FREQ=WEEKLY;COUNT=3", startsOn: 11, open: [11, 18, 25] },
    },
    {
      what: "at one that was moved behind the last one",
      rule: "FREQ=DAILY;COUNT=3",
      touched: [moved(on(2), on(20))],
      from: 2,
      to: 21,
      old: { rule: "FREQ=DAILY;COUNT=3", open: [1, 3] },
      next: { rule: "FREQ=DAILY;COUNT=1", startsOn: 21, open: [21] },
    },
    {
      what: "on a date that was completed, the next one is current",
      rule: "FREQ=DAILY;UNTIL=20270310",
      touched: [over(on(7))],
      from: 5,
      to: 7,
      old: { rule: "FREQ=DAILY;UNTIL=20270304", open: [1, 2, 3, 4] },
      next: { rule: "FREQ=DAILY;UNTIL=20270310", startsOn: 7, open: [8, 9, 10], current: 8 },
    },
  ])("$what", ({ rule, touched = [], from, to = from, newRule, lost = 0, old, next }) => {
    const before = stored(rule, { touched });
    const at = open(before, on(from));

    expect(countLostMoves(before, at, BUDAPEST)).toBe(lost);
    const ended = endBefore(before, at, BUDAPEST);
    expect(ended).toMatchObject({ rule: old.rule, occurrenceDate: on(1) });
    expect(openDays(ended)).toEqual(old.open);

    const change = { from: at, dates: allDay(on(to)), rule: newRule ? ruleOf(newRule) : null, completed: [] };
    const again = startAgain(before, change, BUDAPEST);
    const current = on(next.current ?? next.startsOn);
    expect(again?.repeat).toMatchObject({ rule: next.rule, startsOn: on(next.startsOn), occurrenceDate: current });
    expect(again?.dates).toEqual(allDay(current));
    expect(again && openDays(again.repeat)).toEqual(next.open);
  });
});

describe("starting again at the current occurrence", () => {
  const again = (before: StoredRepeat, to: TaskDates, rule: string | null = null, completed: LocalDate[] = []) => {
    const from = open(before, before.occurrenceDate);
    return startAgain(before, { from, dates: to, rule: rule ? ruleOf(rule) : null, completed }, BUDAPEST);
  };
  const at = (day: number, rule: string, touched: TouchedOccurrence[] = []) =>
    stored(rule, { repeatsFrom: on(day), occurrenceDate: on(day), touched });

  it("gives all of them the new time, with the times that are left", () => {
    const result = again(at(8, "FREQ=WEEKLY;COUNT=5"), timed("2027-03-09T08:00:00Z", "2027-03-08T19:00:00Z"));
    expect(result).toEqual({
      repeat: {
        rule: "FREQ=WEEKLY;COUNT=4",
        startsOn: on(9),
        clockTime: "09:00",
        timeZone: BUDAPEST,
        startDaysBefore: 1,
        startTime: "20:00",
        repeatsFrom: on(9),
        occurrenceDate: on(9),
        touched: [],
      },
      dates: timed("2027-03-09T08:00:00Z", "2027-03-08T19:00:00Z"),
    });
  });

  it("keeps an earlier one that was moved behind it, which can become the current one", () => {
    const before = at(15, "FREQ=WEEKLY", [moved(on(8), on(17))]);
    expect(again(before, allDay(on(16)))?.repeat).toMatchObject({ occurrenceDate: on(16), touched: [moved(on(8), on(17))] });
    expect(again(before, allDay(on(18)))).toMatchObject({ repeat: { occurrenceDate: on(8) }, dates: allDay(on(17)) });
  });

  it("does not bring back completed ones when it moves back, except one that is open", () => {
    const result = again(at(5, "FREQ=DAILY"), allDay(on(3)), null, [on(3), on(4), on(5)]);
    expect(result?.repeat).toMatchObject({ startsOn: on(3), occurrenceDate: on(5), touched: [over(on(3)), over(on(4))] });
  });

  it("keeps the clock time when only the rule changes on a day that skips it", () => {
    const shape = { clockTime: "02:30", timeZone: BUDAPEST };
    const before = stored("FREQ=DAILY", { startsOn: on(28), repeatsFrom: on(28), occurrenceDate: on(28), ...shape });
    const shown = timed("2027-03-28T01:30:00Z");
    expect(open(before, on(28)).dates).toEqual(shown);
    expect(again(before, shown, "FREQ=WEEKLY")).toMatchObject({ repeat: { clockTime: "02:30" }, dates: shown });
  });

  it.each<[string, string, number, string | null]>([
    ["a rule that is kept does not have the date", "FREQ=WEEKLY;BYDAY=MO", 10, null],
    ["a rule that is kept would leave out the short months", "FREQ=MONTHLY", 31, null],
    ["a rule that is kept ends before the date", "FREQ=WEEKLY;UNTIL=20270315", 16, null],
    ["a new rule ends before its first date", "FREQ=DAILY", 9, "FREQ=WEEKLY;BYDAY=MO;UNTIL=20270312"],
  ])("does nothing if %s", (_what, rule, to, newRule) => {
    expect(again(stored(rule), allDay(on(to)), newRule)).toBeNull();
  });

  it("does nothing if all that is left was completed", () => {
    expect(again(stored("FREQ=DAILY;UNTIL=20270302", { touched: [over(on(2))] }), allDay(on(2)))).toBeNull();
  });
});

it("counts by the date that later ones have now, and not the one that is named", () => {
  const touched = [moved(on(8), on(9)), moved(on(15), on(3)), moved(on(22), on(24)), moved(on(29), dates({ dueDate: on(30) }))];
  const before = stored("FREQ=WEEKLY", { touched });
  expect([1, 8, 15, 22, 29].map((day) => countLostMoves(before, open(before, on(day)), BUDAPEST))).toEqual([4, 2, 3, 1, 0]);
});
