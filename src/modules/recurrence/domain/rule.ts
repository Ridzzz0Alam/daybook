import type { LocalDate } from "@/lib/dates/local-date";

/** In the order of a week, with Sunday as 0, as in the settings. RFC 5545 names. */
export const WEEKDAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** Monday to Friday, as RFC 5545 text. */
export const WORKING_DAYS = "MO,TU,WE,TH,FR";

export const MAX_INTERVAL = 999;
export const MAX_COUNT = 999;

/** Where a monthly rule falls in a month. */
export type MonthDay =
  /** 1 to 31. Months that do not have this day are left out, as RFC 5545 says. */
  | { kind: "day"; day: number }
  /** The last day in months that are shorter, so 31 is always the last day. */
  | { kind: "dayOrLast"; day: 29 | 30 | 31 }
  /** `nth` -1 is the last one in the month. */
  | { kind: "weekday"; nth: 1 | 2 | 3 | 4 | -1; weekday: Weekday }
  /** The last day from Monday to Friday. */
  | { kind: "lastWorkingDay" };

/** `count` includes the first occurrence. `until` is the last day that counts. */
export type RepeatEnd = { kind: "never" } | { kind: "count"; count: number } | { kind: "until"; date: LocalDate };

/** What repeats in each period. `null` means: as the date on which the rule starts. */
export type RepeatPattern =
  | { freq: "daily" }
  | { freq: "weekly"; weekdays: readonly Weekday[] | null }
  | { freq: "monthly"; on: MonthDay | null }
  | { freq: "yearly"; on: "lastDayOfFebruary" | null };

export type RepeatRule = RepeatPattern & {
  /** Every so many days, weeks, months or years. */
  interval: number;
  /** Which weeks count when `interval` is more than 1. The same values as in the settings. */
  weekStart: 0 | 1 | 6;
  end: RepeatEnd;
};

/** The day for "every month" on the day of `date`: from the 29th on, shorter months use their last day. */
export function monthDayOf(date: LocalDate): MonthDay {
  const day = Number(date.slice(8));
  return day === 29 || day === 30 || day === 31 ? { kind: "dayOrLast", day } : { kind: "day", day };
}

/** The day for "every year" on `date`: 29 February becomes 28 February in other years. */
export function yearDayOf(date: LocalDate): "lastDayOfFebruary" | null {
  return date.slice(5) === "02-29" ? "lastDayOfFebruary" : null;
}
