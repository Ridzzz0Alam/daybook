import { addDays, isValidDate, type LocalDate } from "@/lib/dates/local-date";
import type { LocalTime } from "@/lib/dates/zoned";
import { firstFittingDate } from "@/modules/recurrence/domain/occurrences";
import {
  type MonthDay,
  monthDayOf,
  type RepeatEnd,
  type RepeatPattern,
  type RepeatRule,
  type Weekday,
  WEEKDAYS,
  yearDayOf,
} from "@/modules/recurrence/domain/rule";
import type { WeekStart } from "@/modules/settings/domain/settings";
import { countOf, matchCalendarDate, matchDay, weekdayOf } from "./day-words";
import { matchTime, type TimeMatch } from "./time-words";

/** What repeats. `patternOn` gives the pattern for a rule that starts on a date, and `startFrom` a first date other than the next that fits. */
type What = {
  length: number;
  interval: number;
  patternOn: (start: LocalDate) => RepeatPattern;
  startFrom?: (date: LocalDate) => LocalDate | null;
};

/** How many words belong together, and what they mean. `isPassed` says whether that date with the clock time is over. */
export type RepeatMatch = { length: number; time: LocalTime | null; startOn: StartOn };
type StartOn = (isPassed: (date: LocalDate) => boolean) => { date: LocalDate; rule: RepeatRule } | null;

const FROM_MONDAY: readonly Weekday[] = [...WEEKDAYS.slice(1), WEEKDAYS[0]];
const WORKDAYS = FROM_MONDAY.slice(0, 5);
const UNITS = ["day", "week", "month", "year"] as const;
type Unit = (typeof UNITS)[number];

const weekly = (weekdays: readonly Weekday[]) => (): RepeatPattern => ({ freq: "weekly", weekdays });
const monthly = (on: MonthDay) => (): RepeatPattern => ({ freq: "monthly", on });

/** Whether "every" at the start of `words` begins a repeat, perhaps one that is not understood. */
export function beginsRepeat([first, next]: string[]): boolean {
  if (first !== "every" || next === undefined) return false;
  return [...UNITS, "weekday", "last", "other"].includes(next) || /^\d+$/.test(next) || weekdayOf(next) >= 0;
}

/** "mon", "mon and thu", "mon, wed and fri". */
function matchWeekdays(words: string[], from: number): { to: number; weekdays: Weekday[] } | null {
  const found = new Set<Weekday>();
  let to = from;
  for (let index = from; weekdayOf(words[index]) >= 0; ) {
    found.add(WEEKDAYS[weekdayOf(words[index])]);
    to = index + 1;
    index = to;
    if (words[index] === ",") index++;
    if (words[index] === "and") index++;
    if (index === to) break;
  }
  return found.size > 0 ? { to, weekdays: FROM_MONDAY.filter((weekday) => found.has(weekday)) } : null;
}

/** The day after "every month on": "the 31st". From the 29th on, shorter months use their last day. */
function matchOrdinal(words: string[], from: number): { to: number; on: MonthDay } | null {
  const at = words[from] === "the" ? from + 1 : from;
  const [, number, suffix] = /^([1-9]\d?)(st|nd|rd|th)$/.exec(words[at] ?? "") ?? [];
  const day = Number(number);
  const ending = day >= 11 && day <= 13 ? "th" : (["st", "nd", "rd"][(day % 10) - 1] ?? "th");
  // Any month that has every day.
  return suffix === ending && day <= 31 ? { to: at + 1, on: monthDayOf(`2027-01-${number.padStart(2, "0")}`) } : null;
}

function matchUnit(words: string[]): { length: number; interval: number; unit: Unit } | null {
  for (const unit of UNITS) {
    if (words[1] === unit) return { length: 2, interval: 1, unit };
    const interval = countOf(words[1], words[2], unit);
    if (interval !== null) return { length: 3, interval, unit };
  }
  return null;
}

/** With "on" and a day after the unit, or without. `null` if there is a day after "on" that the unit does not go with. */
function matchDayOfUnit(words: string[], { length, interval, unit }: { length: number; interval: number; unit: Unit }): What | null {
  const from = length + 1;
  if (words[length] === "on") {
    const weekdays = unit === "week" ? matchWeekdays(words, from) : null;
    if (weekdays) return { length: weekdays.to, interval, patternOn: weekly(weekdays.weekdays) };
    const ordinal = unit === "month" ? matchOrdinal(words, from) : null;
    if (ordinal) return { length: ordinal.to, interval, patternOn: monthly(ordinal.on) };
    const day = unit === "year" ? matchCalendarDate(words.slice(from), "2000-01-01") : null;
    // With a year, or as 2027-03-05, it is not a day of every year.
    if (day?.date && day.length === 2) {
      const startFrom = (date: LocalDate) => matchCalendarDate(words.slice(from), date)?.date ?? null;
      return { length: from + 2, interval, patternOn: (start) => ({ freq: "yearly", on: yearDayOf(start) }), startFrom };
    }
    if (words[from] === "the" || /^\d/.test(words[from] ?? "") || matchDay(words.slice(length), "2000-01-01", 1)) return null;
  }
  const patternOn = (start: LocalDate): RepeatPattern => {
    if (unit === "day") return { freq: "daily" };
    if (unit === "week") return { freq: "weekly", weekdays: [WEEKDAYS[new Date(`${start}T00:00:00Z`).getUTCDay()]] };
    if (unit === "month") return { freq: "monthly", on: monthDayOf(start) };
    return { freq: "yearly", on: yearDayOf(start) };
  };
  return { length, interval, patternOn };
}

function matchWhat(words: string[]): What | null {
  if (words[1] === "weekday") return { length: 2, interval: 1, patternOn: weekly(WORKDAYS) };
  const last = words[1] === "last" ? weekdayOf(words[2]) : -1;
  if (last >= 0) return { length: 3, interval: 1, patternOn: monthly({ kind: "weekday", nth: -1, weekday: WEEKDAYS[last] }) };
  const weekdays = matchWeekdays(words, 1);
  if (weekdays) return { length: weekdays.to, interval: 1, patternOn: weekly(weekdays.weekdays) };
  const unit = matchUnit(words);
  return unit && matchDayOfUnit(words, unit);
}

/** "until 30 june" and "for 10 times". `end` is `null` if it is not clear when the repeat ends. */
function matchEnd(words: string[], today: LocalDate, weekStart: WeekStart): { length: number; end: RepeatEnd | null } | null {
  if (words[0] === "until") {
    const day = matchDay(words.slice(1), today, weekStart);
    return { length: 1 + (day?.length ?? 0), end: day?.date ? { kind: "until", date: day.date } : null };
  }
  if (words[0] !== "for" || !/^\d/.test(words[1] ?? "")) return null;
  const count = countOf(words[1], words[2], "time");
  return { length: 3, end: count === null ? null : { kind: "count", count } };
}

/**
 * Words that would change the repeat, but are not understood: "every day except sunday", "every friday or monday", and
 * those after a comma: "every day, until june".
 */
function goesOn(words: string[], today: LocalDate, weekStart: WeekStart): boolean {
  const from = words.findIndex((word) => !["and", "or", "from", ","].includes(word));
  if (from < 0) return false;
  const rest = words.slice(from);
  const [first, second] = rest;
  if (["except", "starting", "until"].includes(first)) return true;
  if (["at", "for"].includes(first) && /^\d/.test(second ?? "")) return true;
  // "on the 1st and the 15th", "every monday and every friday".
  if (from > 0 && (matchOrdinal(rest, 0) !== null || beginsRepeat(rest))) return true;
  return matchTime(rest) !== null || matchDay(rest, today, weekStart) !== null;
}

/** The repeat that `words` begins with, where `beginsRepeat` is true. `null` if it is not understood, or not clear. */
export function matchRepeat(words: string[], today: LocalDate, weekStart: WeekStart): RepeatMatch | null {
  const what = matchWhat(words);
  if (!what) return null;
  let { length } = what;
  let time: LocalTime | null = null;
  let end: RepeatEnd | null = null;
  // The time and the end, in either order.
  for (;;) {
    const rest: string[] = words.slice(length);
    const clock: TimeMatch | null = time === null ? matchTime(rest) : null;
    const ending: ReturnType<typeof matchEnd> = end === null ? matchEnd(rest, today, weekStart) : null;
    if (clock) {
      time = clock.time;
      length += clock.length;
    } else if (ending) {
      if (!ending.end) return null;
      end = ending.end;
      length += ending.length;
    } else break;
  }
  if (goesOn(words.slice(length), today, weekStart)) return null;

  const ruleOn = (start: LocalDate): RepeatRule => ({
    ...what.patternOn(start),
    interval: what.interval,
    weekStart,
    end: end ?? { kind: "never" },
  });
  const startFrom = what.startFrom ?? ((date: LocalDate) => (isValidDate(date) ? firstFittingDate(ruleOn(date), date) : null));
  return {
    length,
    time,
    startOn(isPassed) {
      const next = startFrom(today);
      const date = next !== null && isPassed(next) ? startFrom(addDays(next, 1)) : next;
      if (date === null || (end?.kind === "until" && end.date < date)) return null;
      return { date, rule: ruleOn(date) };
    },
  };
}
