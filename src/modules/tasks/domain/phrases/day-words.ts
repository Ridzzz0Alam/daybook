import { addDays, addMonths, daysBetween, isValidDate, startOfWeek, type LocalDate } from "@/lib/dates/local-date";
import type { WeekStart } from "@/modules/settings/domain/settings";
import { isHalf } from "./time-words";

/** How many words belong together, and the day they mean: `null` if they look like a date but do not clearly mean one. */
export type DayMatch = { length: number; date: LocalDate | null };

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];

/** Leap years are at most this far apart in the years that Daybook allows. */
const LEAP_YEARS_APART = 4;

/** Short names that are not the first three letters. */
const LONGER_SHORT_NAMES = ["sept", "tues", "thurs"];

/** The place in the list of a name, in full or short. -1 if it is not there. */
const placeOf = (names: string[], word: string | undefined) =>
  names.findIndex(
    (name) =>
      name === word ||
      name.slice(0, 3) === word ||
      (word !== undefined && LONGER_SHORT_NAMES.includes(word) && name.startsWith(word)),
  );

/** Sunday is 0, as in the settings. Short names count too. */
export const weekdayOf = (word: string | undefined): number => placeOf(WEEKDAYS, word);

const allowed = (date: LocalDate): LocalDate | null => (isValidDate(date) ? date : null);

/** A number from 1 to 999 without zeros in front, with its unit in the right form: "1 day", "2 days". */
export function countOf(count: string | undefined, unit: string | undefined, singular: string): number | null {
  if (count === undefined || !/^[1-9]\d{0,2}$/.test(count)) return null;
  return unit === (count === "1" ? singular : `${singular}s`) ? Number(count) : null;
}

/** A day and a month. Without a year it is the next such date, which can be today. */
function dateOf(day: string, month: number, year: string | undefined, today: LocalDate): LocalDate | null {
  const inYear = (value: number | string) => allowed(`${value}-${String(month + 1).padStart(2, "0")}-${day.padStart(2, "0")}`);
  if (year !== undefined) return inYear(year);
  // A day that not even a leap year has, such as 31 April.
  if (inYear(2000) === null) return null;
  const thisYear = Number(today.slice(0, 4));
  for (let next = thisYear; next <= thisYear + LEAP_YEARS_APART; next++) {
    const date = inYear(next);
    if (date !== null && date >= today) return date;
  }
  return null;
}

/** "5 march", "march 5", both perhaps with a year, and "2027-03-05". */
export function matchCalendarDate(words: string[], today: LocalDate): DayMatch | null {
  const [first, second] = words;
  if (/^\d{4}-\d{2}-\d{2}$/.test(first)) return { length: 1, date: allowed(first) };

  const isDay = (word: string | undefined) => word !== undefined && /^\d{1,2}$/.test(word);
  const monthFirst = placeOf(MONTHS, first);
  const month = monthFirst >= 0 ? monthFirst : placeOf(MONTHS, second);
  const day = monthFirst >= 0 ? second : first;
  if (month < 0 || !isDay(day)) return null;

  const isYear = (word: string | undefined) => word !== undefined && /^\d{4}$/.test(word);
  if (isYear(words[2])) return { length: 3, date: dateOf(day, month, words[2], today) };
  // "march 5, 2028": without the year this would be a wrong date.
  if (words[2] === "," && isYear(words[3])) return { length: 4, date: null };
  // "march 5 april" and "march 5 pm" have two readings.
  if (monthFirst >= 0 && (placeOf(MONTHS, words[2]) >= 0 || isHalf(words[2]))) return { length: 3, date: null };
  return { length: 2, date: dateOf(day, month, undefined, today) };
}

/** A weekday never means today. */
function nextWeekday(weekday: number, today: LocalDate): LocalDate | null {
  const todayIs = daysBetween(startOfWeek(today, 0), today);
  return allowed(addDays(today, ((weekday - todayIs + 6) % 7) + 1));
}

function matchNext(word: string | undefined, today: LocalDate, weekStart: WeekStart): DayMatch | null {
  if (word === "month") return { length: 2, date: allowed(addMonths(`${today.slice(0, 7)}-01`, 1)) };
  const nextWeek = addDays(startOfWeek(today, weekStart), 7);
  if (word === "week") return { length: 2, date: allowed(nextWeek) };
  const weekday = weekdayOf(word);
  return weekday < 0 ? null : { length: 2, date: allowed(addDays(nextWeek, (weekday - weekStart + 7) % 7)) };
}

function matchIn(count: string | undefined, unit: string | undefined, today: LocalDate): DayMatch | null {
  const days = countOf(count, unit, "day");
  if (days !== null) return { length: 3, date: allowed(addDays(today, days)) };
  const weeks = countOf(count, unit, "week");
  return weeks === null ? null : { length: 3, date: allowed(addDays(today, weeks * 7)) };
}

/** Words about a day that can mean two things, or that are not supported. They give no date, and neither does a time next to them. */
function matchUnclear([first, second, third]: string[]): DayMatch | null {
  if (first === "last" && weekdayOf(second) >= 0) return { length: 2, date: null };
  if (first === "next" && second === "year") return { length: 2, date: null };
  if (first === "in" && /^\d+$/.test(second) && /^(minute|hour|day|week|month|year)s?$/.test(third)) return { length: 3, date: null };
  const isUnclear =
    ["yesterday", "tonight", "midnight"].includes(first) ||
    weekdayOf(first) >= 0 ||
    placeOf(MONTHS, first) >= 0 ||
    /^\d{1,2}(st|nd|rd|th|\/\d{1,2}(\/\d{2,4})?)$/.test(first);
  return isUnclear ? { length: 1, date: null } : null;
}

/** The words for a day that `words` begins with. */
export function matchDay(words: string[], today: LocalDate, weekStart: WeekStart): DayMatch | null {
  const [first, second, third] = words;
  if (first === "today") return { length: 1, date: allowed(today) };
  if (first === "tomorrow") return { length: 1, date: allowed(addDays(today, 1)) };
  if (first === "next") return matchNext(second, today, weekStart) ?? matchUnclear(words);
  if (first === "in") return matchIn(second, third, today) ?? matchUnclear(words);
  if (first === "on" && second !== undefined) {
    const weekday = weekdayOf(second);
    if (weekday >= 0) return { length: 2, date: nextWeekday(weekday, today) };
    const match = matchCalendarDate(words.slice(1), today);
    return match && { ...match, length: match.length + 1 };
  }
  if (WEEKDAYS.includes(first)) return { length: 1, date: nextWeekday(weekdayOf(first), today) };
  return matchCalendarDate(words, today) ?? matchUnclear(words);
}
