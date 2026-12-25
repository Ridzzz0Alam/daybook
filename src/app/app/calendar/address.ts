import { addDays, isValidDate, type LocalDate, startOfWeek } from "@/lib/dates/local-date";
import type { WeekStart } from "@/modules/settings/domain/settings";
import { type DayRange, MAX_DAYS } from "@/modules/tasks/domain/calendar";
import { FIRST_DAY, fullWeeksOf, hasMonthBeside, LAST_DAY, stepMonths } from "../dates/month";

/** The views that the calendar has. The first is the one without a view in the address. */
const VIEWS = ["agenda", "month", "week", "three-days", "day", "timeline"] as const;
export type CalendarViewName = (typeof VIEWS)[number];

/** How many days the agenda shows at first, how many "Previous" and "Next" move it, and how many "Load more" adds. */
export const PERIOD_DAYS = 30;

export type Address = { view: CalendarViewName; date: LocalDate | null };

/**
 * What the address of the calendar says. Without a date, it is about today. `wrong` names what it cannot use, which
 * should be taken out.
 */
export function readAddress(query: { get: (name: string) => string | null }): Address & { wrong: string[] } {
  const name = query.get("view");
  const view = VIEWS.find((known) => known === name);
  const date = query.get("date");
  const isDate = date !== null && isValidDate(date);
  return {
    view: view ?? VIEWS[0],
    date: isDate ? date : null,
    wrong: [...(name === null || view ? [] : ["view"]), ...(date === null || isDate ? [] : ["date"])],
  };
}

export function periodFrom(from: LocalDate, days: number): DayRange {
  const to = addDays(from, days - 1);
  return { from, to: to < LAST_DAY ? to : LAST_DAY };
}

/** How many days a view has, and how far "Previous" and "Next" move it. A month goes by months. */
const LENGTHS: Record<Exclude<CalendarViewName, "month">, number> = {
  agenda: PERIOD_DAYS,
  week: 7,
  "three-days": 3,
  day: 1,
  timeline: 28,
};

/** The days that a view shows. A month has whole weeks, and `days` is the length of an agenda. */
export function periodOf(
  view: CalendarViewName,
  day: LocalDate,
  { days, weekStart }: { days: number; weekStart: WeekStart },
): DayRange {
  if (view === "agenda") return periodFrom(day, days);
  if (view === "week" || view === "timeline") {
    const { from, to } = periodFrom(startOfWeek(day, weekStart), LENGTHS[view]);
    return { from: from < FIRST_DAY ? FIRST_DAY : from, to };
  }
  if (view !== "month") return periodFrom(day, LENGTHS[view]);
  const shown = fullWeeksOf(day, weekStart)
    .flat()
    .filter((date) => date !== null);
  return { from: shown[0] ?? day, to: shown.at(-1) ?? day };
}

/** The date that "Previous" (-1) or "Next" (1) goes to, or `null` if tasks cannot have such a date. */
export function stepFrom(view: CalendarViewName, day: LocalDate, side: -1 | 1): LocalDate | null {
  if (view === "month") return hasMonthBeside(day, side) ? stepMonths(day, side) : null;
  const next = addDays(day, side * LENGTHS[view]);
  return next < FIRST_DAY || next > LAST_DAY ? null : next;
}

/** The length of the period with 30 days more, as far as one request and the calendar go. `null` if it cannot grow. */
export function moreDays(from: LocalDate, days: number): number | null {
  if (days >= MAX_DAYS || periodFrom(from, days).to === LAST_DAY) return null;
  return Math.min(days + PERIOD_DAYS, MAX_DAYS);
}
