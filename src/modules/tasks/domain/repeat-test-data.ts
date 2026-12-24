import { parseRule } from "@/modules/recurrence/domain/rule-text";
import { seriesOf, type StoredRepeat, type TouchedOccurrence } from "./repeats";
import { NO_DATES, type TaskDates } from "./schedule";

/** What the tests of repeats share. */

export const BUDAPEST = "Europe/Budapest";
export const dates = (change: Partial<TaskDates>): TaskDates => ({ ...NO_DATES, ...change });
export const allDay = (dueDate: string) => dates({ dueDate });
export const timed = (dueAt: string, startAt?: string, timeZone = BUDAPEST) =>
  dates({ dueAt: new Date(dueAt), startAt: startAt ? new Date(startAt) : null, timeZone });

export const moved = (originalDate: string, to: string | TaskDates): TouchedOccurrence => ({
  ...(typeof to === "string" ? allDay(to) : to),
  originalDate,
  state: "moved",
});
export const over = (originalDate: string, state: "skipped" | "completed" = "completed"): TouchedOccurrence => ({
  ...NO_DATES,
  originalDate,
  state,
});

/** All dates in these tests are in March 2027, which begins on a Monday. */
export const on = (day: number) => `2027-03-${String(day).padStart(2, "0")}`;

/** All-day, without a start and with nothing done yet, unless `change` says something else. */
export function stored(rule: string, change: Partial<StoredRepeat> = {}): StoredRepeat {
  const shape = { clockTime: null, timeZone: null, startDaysBefore: null, startTime: null };
  return { rule, startsOn: on(1), ...shape, repeatsFrom: on(1), occurrenceDate: on(1), touched: [], ...change };
}

export const series = (rule: string, change?: Partial<StoredRepeat>) => seriesOf(stored(rule, change));

export const ruleOf = (text: string) => {
  const parsed = parseRule(text);
  if (!parsed.ok) throw new Error(`Refused: ${text}`);
  return parsed.rule;
};
