import fc from "fast-check";
import { addDays, daysBetween } from "@/lib/dates/local-date";
import { firstFittingDate, LAST_DATE, type Repeat } from "@/modules/recurrence/domain/occurrences";
import { MAX_COUNT, MAX_INTERVAL, type RepeatEnd, type RepeatPattern, type RepeatRule } from "@/modules/recurrence/domain/rule";

const FIRST_DATE = "1970-01-01";

/** Any date that a task can have. */
export const dates = fc
  .integer({ min: 0, max: daysBetween(FIRST_DATE, LAST_DATE) })
  .map((days) => addDays(FIRST_DATE, days));

const weekday = fc.constantFrom("MO", "TU", "WE", "TH", "FR", "SA", "SU");
const weekdays = fc.subarray(["MO", "TU", "WE", "TH", "FR", "SA", "SU"] as const, { minLength: 1 });
const monthDay = fc.oneof(
  fc.record({ kind: fc.constant("day"), day: fc.integer({ min: 1, max: 31 }) }),
  fc.record({ kind: fc.constant("dayOrLast"), day: fc.constantFrom(29, 30, 31) }),
  fc.record({ kind: fc.constant("weekday"), nth: fc.constantFrom(1, 2, 3, 4, -1), weekday }),
  fc.constant({ kind: "lastWorkingDay" } as const),
);

const pattern: fc.Arbitrary<RepeatPattern> = fc.oneof(
  fc.constant({ freq: "daily" } as const),
  fc.record({ freq: fc.constant("weekly"), weekdays: fc.option(weekdays) }),
  { weight: 3, arbitrary: fc.record({ freq: fc.constant("monthly"), on: fc.option(monthDay, { freq: 9 }) }) },
  fc.record({ freq: fc.constant("yearly"), on: fc.constantFrom(null, "lastDayOfFebruary") }),
);

const end: fc.Arbitrary<RepeatEnd> = fc.oneof(
  fc.constant({ kind: "never" } as const),
  fc.record({ kind: fc.constant("count"), count: fc.oneof(fc.integer({ min: 1, max: 20 }), fc.integer({ min: 1, max: MAX_COUNT })) }),
  fc.record({ kind: fc.constant("until"), date: dates }),
);

/** Any supported rule. Short intervals and counts come up more often, because more happens in them. */
export const rules: fc.Arbitrary<RepeatRule> = fc
  .record({
    pattern,
    interval: fc.oneof({ weight: 4, arbitrary: fc.integer({ min: 1, max: 5 }) }, fc.integer({ min: 1, max: MAX_INTERVAL })),
    weekStart: fc.constantFrom(0, 1, 6),
    end,
  })
  .map(({ pattern, ...rest }) => ({ ...pattern, ...rest }));

/** Any rule with a start that fits it. */
export const repeats: fc.Arbitrary<Repeat> = fc
  .record({ rule: rules, date: dates })
  .map(({ rule, date }) => ({ rule, startsOn: firstFittingDate(rule, date) }))
  .filter((repeat): repeat is Repeat => repeat.startsOn !== null);

/** A rule and a range that is often close to its start, and sometimes years later. */
export const repeatsWithRange = fc
  .record({
    repeat: repeats,
    offset: fc.oneof(fc.integer({ min: -100, max: 1000 }), fc.integer({ min: 0, max: 40_000 })),
    length: fc.integer({ min: 0, max: 800 }),
  })
  .map(({ repeat, offset, length }) => {
    const from = addDays(repeat.startsOn, offset);
    return { repeat, from, to: addDays(from, length) };
  });
