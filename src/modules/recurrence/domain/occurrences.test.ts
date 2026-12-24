import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { addDays, isValidDate } from "@/lib/dates/local-date";
import { localToInstant } from "@/lib/dates/zoned";
import { describeInMachineZones } from "@/test/machine-zones";
import { dates, repeats, repeatsWithRange, rules } from "@/test/repeat-rules";
import {
  countOccurrencesBefore,
  firstFittingDate,
  firstOccurrenceFrom,
  isOccurrence,
  LAST_DATE,
  occurrencesInRange,
  type Repeat,
} from "./occurrences";
import { monthDayOf, yearDayOf, type RepeatRule } from "./rule";

const always = { interval: 1, weekStart: 1, end: { kind: "never" } } as const;
const daily: RepeatRule = { freq: "daily", ...always };
const mondays: RepeatRule = { freq: "weekly", weekdays: ["MO"], ...always };

describe("occurrences", () => {
  it("ends with the last date that a task can have", () => {
    expect(isValidDate(LAST_DATE)).toBe(true);
    expect(isValidDate(addDays(LAST_DATE, 1))).toBe(false);
    expect(firstOccurrenceFrom({ rule: daily, startsOn: "2027-03-01" }, addDays(LAST_DATE, 1))).toBeNull();
  });

  it("finds the first occurrence on or after a date", () => {
    const repeat: Repeat = { rule: mondays, startsOn: "2027-03-01" };

    expect(firstOccurrenceFrom(repeat, "2027-01-01")).toBe("2027-03-01");
    expect(firstOccurrenceFrom(repeat, "2027-03-08")).toBe("2027-03-08");
    expect(firstOccurrenceFrom(repeat, "2027-03-09")).toBe("2027-03-15");
  });

  it("knows whether a date is an occurrence", () => {
    const repeat: Repeat = { rule: { ...mondays, interval: 2, end: { kind: "count", count: 2 } }, startsOn: "2027-03-01" };

    expect(["2027-02-15", "2027-03-01", "2027-03-02", "2027-03-08", "2027-03-15", "2027-03-29"].map((date) => isOccurrence(repeat, date))).toEqual([
      false,
      true,
      false,
      false,
      true,
      false,
    ]);
  });

  it("counts the occurrences before a date", () => {
    const repeat: Repeat = { rule: { ...mondays, end: { kind: "count", count: 5 } }, startsOn: "2027-03-01" };

    expect(["2027-02-01", "2027-03-01", "2027-03-02", "2027-03-15", "2028-01-01"].map((date) => countOccurrencesBefore(repeat, date))).toEqual([
      0, 0, 1, 2, 5,
    ]);
  });

  it.each([
    ["2027-01-28", "2027-02-28", "2027-03-28"],
    ["2027-01-29", "2027-02-28", "2027-03-29"],
    ["2027-01-30", "2027-02-28", "2027-03-30"],
    ["2027-01-31", "2027-02-28", "2027-03-31"],
  ])("repeats every month on the day of %s, or on the last day", (startsOn, february, march) => {
    const rule: RepeatRule = { freq: "monthly", on: monthDayOf(startsOn), ...always };

    expect(occurrencesInRange({ rule, startsOn }, startsOn, "2027-03-31")).toEqual([startsOn, february, march]);
  });

  it.each([
    ["2028-02-29", "2029-02-28"],
    ["2028-02-28", "2029-02-28"],
    ["2027-03-05", "2028-03-05"],
  ])("repeats every year on the day of %s, or on 28 February", (startsOn, nextYear) => {
    const rule: RepeatRule = { freq: "yearly", on: yearDayOf(startsOn), ...always };

    expect(firstOccurrenceFrom({ rule, startsOn }, addDays(startsOn, 1))).toBe(nextYear);
  });

  it("gives a date in 2099 of a daily rule from 2000 in under 50 ms", () => {
    // The fastest of a few runs, so that a busy machine does not fail the test. Counting from 2000 is too slow in every run.
    const times = Array.from({ length: 10 }, () => {
      const start = performance.now();
      expect(occurrencesInRange({ rule: daily, startsOn: "2000-01-01" }, "2099-01-01", "2099-12-31")).toHaveLength(365);
      return performance.now() - start;
    });

    expect(Math.min(...times)).toBeLessThan(50);
  });
});

describe("occurrences of random rules", () => {
  it("only go forward, stay in the range and are never given twice", () => {
    fc.assert(
      fc.property(repeatsWithRange, ({ repeat, from, to }) => {
        const found = occurrencesInRange(repeat, from, to);

        found.forEach((date, index) => {
          expect(date >= from && date <= to && date >= repeat.startsOn).toBe(true);
          if (index > 0) expect(date > found[index - 1]).toBe(true);
        });
      }),
    );
  });

  it("are the same in two neighbouring ranges as in one large range", () => {
    fc.assert(
      fc.property(repeatsWithRange, fc.nat(800), ({ repeat, from, to }, length) => {
        const end = addDays(to, length);

        expect([...occurrencesInRange(repeat, from, to), ...occurrencesInRange(repeat, addDays(to, 1), end)]).toEqual(
          occurrencesInRange(repeat, from, end),
        );
      }),
    );
  });

  it("begin with the start, unless the rule ends before it", () => {
    fc.assert(
      fc.property(repeats, ({ rule, startsOn }) => {
        const endsBefore = rule.end.kind === "until" && rule.end.date < startsOn;

        expect(firstOccurrenceFrom({ rule, startsOn }, "1970-01-01")).toBe(endsBefore ? null : startsOn);
      }),
    );
  });

  it("agree with the questions about one date", () => {
    fc.assert(
      fc.property(repeatsWithRange, ({ repeat, from, to }) => {
        const found = occurrencesInRange(repeat, from, to);

        expect(isOccurrence(repeat, from)).toBe(found[0] === from);
        if (found.length > 0) expect(firstOccurrenceFrom(repeat, from)).toBe(found[0]);
      }),
    );
  });

  it("are as many as the count says", () => {
    fc.assert(
      fc.property(repeats, fc.integer({ min: 1, max: 30 }), ({ rule, startsOn }, count) => {
        const endless = occurrencesInRange({ rule: { ...rule, end: { kind: "never" } }, startsOn }, startsOn, addDays(startsOn, 4000));
        const counted: Repeat = { rule: { ...rule, end: { kind: "count", count } }, startsOn };

        expect(occurrencesInRange(counted, startsOn, addDays(startsOn, 4000))).toEqual(endless.slice(0, count));
        endless.slice(0, count).forEach((date, index) => expect(countOccurrencesBefore(counted, date)).toBe(index));
      }),
      { numRuns: 30 },
    );
  });

  it("begin on the first date that fits, and that date fits itself", () => {
    fc.assert(
      fc.property(rules, dates, (rule, date) => {
        const start = firstFittingDate(rule, date);

        if (start === null) return;
        expect(start >= date).toBe(true);
        expect(firstFittingDate(rule, start)).toBe(start);
      }),
    );
  });
});

describeInMachineZones("moments of random rules", () => {
  it("only go forward in every zone, also when the clocks change", () => {
    const zones = fc.constantFrom("Europe/Budapest", "America/New_York", "America/Santiago", "Australia/Lord_Howe", "Asia/Kolkata");
    const times = fc.constantFrom("00:00", "00:30", "01:30", "02:15", "02:30", "03:00", "23:59");

    fc.assert(
      fc.property(repeatsWithRange, zones, times, ({ repeat, from, to }, zone, time) => {
        const found = occurrencesInRange(repeat, from, to).map((date) => localToInstant({ date, time }, zone).instant.getTime());

        expect(found).toEqual([...new Set(found)].sort((a, b) => a - b));
      }),
    );
  });
});
