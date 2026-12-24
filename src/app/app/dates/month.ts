import { addDays, addMonths, type LocalDate, startOfWeek } from "@/lib/dates/local-date";
import type { WeekStart } from "@/modules/settings/domain/settings";

/** The first and the last day that a task can have. */
export const FIRST_DAY = "1970-01-01";
export const LAST_DAY = "2099-12-31";

const within = (date: LocalDate): LocalDate => (date < FIRST_DAY ? FIRST_DAY : date > LAST_DAY ? LAST_DAY : date);

const monthOf = (date: LocalDate) => date.slice(0, 7);

/** The same day some months on, or the last day of a shorter month. */
export const stepMonths = (date: LocalDate, months: number): LocalDate => within(addMonths(date, months));

/** Whether there is a month before (-1) or after (1) the one of `date`. */
export const hasMonthBeside = (date: LocalDate, side: -1 | 1): boolean =>
  monthOf(date) !== monthOf(side === -1 ? FIRST_DAY : LAST_DAY);

/** The weeks of the month that `date` is in, seven days each, with `null` for days of other months. */
export function weeksOf(date: LocalDate, weekStart: WeekStart): (LocalDate | null)[][] {
  const month = monthOf(date);
  const weeks: (LocalDate | null)[][] = [];
  for (let day = startOfWeek(`${month}-01`, weekStart); monthOf(day) <= month; day = addDays(day, 7)) {
    const week = Array.from({ length: 7 }, (_, index) => addDays(day, index));
    weeks.push(week.map((other) => (monthOf(other) === month ? other : null)));
  }
  return weeks;
}

/** Where a key moves the focus in the grid, or `undefined` for a key that does not. */
export function dayForKey(
  date: LocalDate,
  { key, shiftKey }: { key: string; shiftKey: boolean },
  weekStart: WeekStart,
): LocalDate | undefined {
  const months = shiftKey ? 12 : 1;
  switch (key) {
    case "ArrowLeft":
      return within(addDays(date, -1));
    case "ArrowRight":
      return within(addDays(date, 1));
    case "ArrowUp":
      return within(addDays(date, -7));
    case "ArrowDown":
      return within(addDays(date, 7));
    case "Home":
      return within(startOfWeek(date, weekStart));
    case "End":
      return within(addDays(startOfWeek(date, weekStart), 6));
    case "PageUp":
      return stepMonths(date, -months);
    case "PageDown":
      return stepMonths(date, months);
    default:
      return undefined;
  }
}
