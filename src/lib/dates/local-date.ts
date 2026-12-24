import { Temporal } from "temporal-polyfill";

/** A calendar date as "YYYY-MM-DD", without a time or a zone. Two of them compare correctly as text. */
export type LocalDate = string;

const FIRST_YEAR = 1970;
const LAST_YEAR = 2099;

/** Strict "YYYY-MM-DD", a date that exists, in the years 1970 to 2099. For input from outside. */
export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const year = Number(value.slice(0, 4));
  if (year < FIRST_YEAR || year > LAST_YEAR) return false;
  try {
    Temporal.PlainDate.from(value);
    return true;
  } catch {
    return false;
  }
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return Temporal.PlainDate.from(date).add({ days }).toString();
}

/** Keeps the day of the month, or takes the last day of a shorter month: 31 January plus 1 is 28 February. */
export function addMonths(date: LocalDate, months: number): LocalDate {
  return Temporal.PlainDate.from(date).add({ months }).toString();
}

/** How many days `to` is after `from`; negative when it is before. */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Temporal.PlainDate.from(from).until(to, { largestUnit: "day" }).days;
}

/** The first day of the week that `date` is in. `weekStart` counts as in the settings: 0 is Sunday, 1 Monday, 6 Saturday. */
export function startOfWeek(date: LocalDate, weekStart: 0 | 1 | 6): LocalDate {
  const day = Temporal.PlainDate.from(date);
  return day.subtract({ days: (day.dayOfWeek - weekStart + 7) % 7 }).toString();
}
