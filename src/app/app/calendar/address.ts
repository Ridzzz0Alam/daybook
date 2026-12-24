import { addDays, isValidDate, type LocalDate } from "@/lib/dates/local-date";
import { type DayRange, MAX_DAYS } from "@/modules/tasks/domain/calendar";
import { FIRST_DAY, LAST_DAY } from "../dates/month";

/** The views that the calendar has. The first is the one without a view in the address. */
const VIEWS = ["agenda"];

/** How many days the agenda shows at first, how many "Previous" and "Next" move it, and how many "Load more" adds. */
export const PERIOD_DAYS = 30;

/**
 * What the address of the calendar says. Without a date, it is about today. `wrong` names what it cannot use, which
 * should be taken out.
 */
export function readAddress(query: { get: (name: string) => string | null }): { date: LocalDate | null; wrong: string[] } {
  const view = query.get("view");
  const date = query.get("date");
  const isDate = date !== null && isValidDate(date);
  return {
    date: isDate ? date : null,
    wrong: [...(view === null || VIEWS.includes(view) ? [] : ["view"]), ...(date === null || isDate ? [] : ["date"])],
  };
}

export function periodFrom(from: LocalDate, days: number): DayRange {
  const to = addDays(from, days - 1);
  return { from, to: to < LAST_DAY ? to : LAST_DAY };
}

/** Where the period before (-1) or after (1) starts, or `null` if tasks cannot have such a date. */
export function stepPeriod(from: LocalDate, side: -1 | 1): LocalDate | null {
  const next = addDays(from, side * PERIOD_DAYS);
  return next < FIRST_DAY || next > LAST_DAY ? null : next;
}

/** The length of the period with 30 days more, as far as one request and the calendar go. `null` if it cannot grow. */
export function moreDays(from: LocalDate, days: number): number | null {
  if (days >= MAX_DAYS || periodFrom(from, days).to === LAST_DAY) return null;
  return Math.min(days + PERIOD_DAYS, MAX_DAYS);
}
