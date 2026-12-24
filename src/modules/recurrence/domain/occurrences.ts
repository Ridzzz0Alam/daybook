import { addDays, type LocalDate } from "@/lib/dates/local-date";
import { datesInPeriod, periodAt, periodStart, type Repeat } from "./periods";
import type { RepeatRule } from "./rule";

export type { Repeat } from "./periods";

/** The last date that a task can have (spec 004). Rules without an end stop here. */
export const LAST_DATE: LocalDate = "2099-12-31";

/**
 * The occurrences between two dates, both included, one at a time. Starts close to `from`, except for a rule with a
 * count: how many are left is only known by counting from the start, at most 999 steps.
 */
function* occurrences(repeat: Repeat, from: LocalDate, to: LocalDate = LAST_DATE): Generator<LocalDate, undefined> {
  const { end } = repeat.rule;
  const until = end.kind === "until" ? end.date : LAST_DATE;
  const last = [to, until, LAST_DATE].reduce((a, b) => (a < b ? a : b));
  let left = end.kind === "count" ? end.count : Infinity;

  for (let period = end.kind === "count" ? 0 : periodAt(repeat, from); ; period++) {
    const start = periodStart(repeat, period);
    if (start > last) return;
    for (const date of datesInPeriod(repeat, start)) {
      if (date < repeat.startsOn) continue;
      if (date > last || left === 0) return;
      left--;
      if (date >= from) yield date;
    }
  }
}

/** All occurrences from `from` to `to`, both included, in order. */
export function occurrencesInRange(repeat: Repeat, from: LocalDate, to: LocalDate): LocalDate[] {
  return [...occurrences(repeat, from, to)];
}

/** The first occurrence on or after `date`, or null if the rule has ended by then. */
export function firstOccurrenceFrom(repeat: Repeat, date: LocalDate): LocalDate | null {
  return occurrences(repeat, date).next().value ?? null;
}

/** The first occurrence after a completed one that is not before today, or null. Missed ones are passed over. */
export function nextOccurrence(repeat: Repeat, completed: LocalDate, today: LocalDate): LocalDate | null {
  const dayAfter = addDays(completed, 1);
  return firstOccurrenceFrom(repeat, dayAfter > today ? dayAfter : today);
}

export function isOccurrence(repeat: Repeat, date: LocalDate): boolean {
  return occurrencesInRange(repeat, date, date).length === 1;
}

/** How many occurrences come before `date`. For a rule with a count, the rest is what is left from `date` on. */
export function countOccurrencesBefore(repeat: Repeat, date: LocalDate): number {
  return occurrencesInRange(repeat, repeat.startsOn, addDays(date, -1)).length;
}

/**
 * Where a rule starts when `date` was chosen: the first date on or after it that fits, or null if there is none before
 * 2100. The interval and the end play no part, because both are counted from the start.
 */
export function firstFittingDate(rule: RepeatRule, date: LocalDate): LocalDate | null {
  return firstOccurrenceFrom({ rule: { ...rule, interval: 1, end: { kind: "never" } }, startsOn: date }, date);
}
