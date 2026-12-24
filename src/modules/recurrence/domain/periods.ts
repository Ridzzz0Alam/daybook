import { addDays, addMonths, daysBetween, startOfWeek, type LocalDate } from "@/lib/dates/local-date";
import { WEEKDAYS, type MonthDay, type RepeatRule, type Weekday } from "./rule";

/**
 * A rule and the date it starts on, which must be a date that fits the rule (`firstFittingDate`): it is the first
 * occurrence, and the intervals are counted from it.
 */
export type Repeat = { rule: RepeatRule; startsOn: LocalDate };

/**
 * The first day of a period of the rule: a day, week, month or year in which it can have occurrences. Period 0 has the
 * start in it. With an interval, the periods in between are not numbered.
 */
export function periodStart(repeat: Repeat, period: number): LocalDate {
  const steps = period * repeat.rule.interval;
  switch (repeat.rule.freq) {
    case "daily":
      return addDays(repeat.startsOn, steps);
    case "weekly":
      return addDays(firstPeriodStart(repeat), steps * 7);
    case "monthly":
      return addMonths(firstPeriodStart(repeat), steps);
    case "yearly":
      return addMonths(firstPeriodStart(repeat), steps * 12);
  }
}

function firstPeriodStart({ rule, startsOn }: Repeat): LocalDate {
  if (rule.freq === "daily") return startsOn;
  if (rule.freq === "weekly") return startOfWeek(startsOn, rule.weekStart);
  // A year has occurrences in one month only, so that month stands for it.
  if (rule.freq === "yearly" && rule.on) return `${startsOn.slice(0, 4)}-02-01`;
  return `${startsOn.slice(0, 7)}-01`;
}

/** The last period that begins on or before `date`, worked out without looking at the ones before it. */
export function periodAt(repeat: Repeat, date: LocalDate): number {
  const first = firstPeriodStart(repeat);
  if (date <= first) return 0;
  const { freq, interval } = repeat.rule;
  if (freq === "daily") return Math.floor(daysBetween(first, date) / interval);
  if (freq === "weekly") return Math.floor(daysBetween(first, date) / 7 / interval);
  const months = (Number(date.slice(0, 4)) - Number(first.slice(0, 4))) * 12 + Number(date.slice(5, 7)) - Number(first.slice(5, 7));
  return Math.floor(months / (freq === "yearly" ? 12 : 1) / interval);
}

/** The dates that the rule gives in the period that begins on `start`, in order. The first period can have some before `startsOn`. */
export function datesInPeriod({ rule, startsOn }: Repeat, start: LocalDate): LocalDate[] {
  switch (rule.freq) {
    case "daily":
      return [start];
    case "weekly":
      if (!rule.weekdays) return [addDays(start, daysAfter(rule.weekStart, weekdayOf(startsOn)))];
      return rule.weekdays.map((weekday) => addDays(start, daysAfter(rule.weekStart, indexOf(weekday)))).sort();
    case "monthly":
      return dayInMonth(start, rule.on ?? sameDay(startsOn));
    case "yearly":
      return dayInMonth(start, rule.on ? { kind: "dayOrLast", day: 31 } : sameDay(startsOn));
  }
}

function sameDay(date: LocalDate): MonthDay {
  return { kind: "day", day: Number(date.slice(8)) };
}

/** One date, or none if the month does not have it. */
function dayInMonth(first: LocalDate, on: MonthDay): LocalDate[] {
  const last = addDays(addMonths(first, 1), -1);
  const length = Number(last.slice(8));
  switch (on.kind) {
    case "day":
      return on.day <= length ? [addDays(first, on.day - 1)] : [];
    case "dayOrLast":
      return [addDays(first, Math.min(on.day, length) - 1)];
    case "weekday":
      if (on.nth === -1) return [addDays(last, -daysAfter(indexOf(on.weekday), weekdayOf(last)))];
      return [addDays(first, daysAfter(weekdayOf(first), indexOf(on.weekday)) + 7 * (on.nth - 1))];
    case "lastWorkingDay": {
      const weekday = weekdayOf(last);
      return [addDays(last, weekday === 6 ? -1 : weekday === 0 ? -2 : 0)];
    }
  }
}

function indexOf(weekday: Weekday): number {
  return WEEKDAYS.indexOf(weekday);
}

/** 0 is Sunday. */
export function weekdayOf(date: LocalDate): number {
  return daysBetween(startOfWeek(date, 0), date);
}

/** How many days after weekday `from` the next weekday `to` is, 0 to 6. */
function daysAfter(from: number, to: number): number {
  return (to - from + 7) % 7;
}
