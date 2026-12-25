import { addDays, daysBetween, type LocalDate } from "@/lib/dates/local-date";
import { instantToLocal, localToInstant, rangeOfDays } from "@/lib/dates/zoned";
import { datesIn, NO_DATES, type TaskDates, wrongDateFields } from "@/modules/tasks/domain/schedule";

/* From where the pointer is to the dates of a task, pure. */

const MINUTE = 60_000;
const STEP = 15;

/** A place in the calendar. `minute` is counted from the first moment of the day, and `null` where there are no hours. */
export type Spot = { day: LocalDate; minute: number | null };

/**
 * The dates of a task that was taken at `from` and is let go at `to`. It moves as a whole and keeps its length. `null` if a
 * task cannot be there.
 */
export function movedDates(task: TaskDates, from: Spot, to: Spot, timeZone: string): TaskDates | null {
  // Anything else in `task` may be out of date by the time this is saved.
  const dates = datesIn(task);
  const days = daysBetween(from.day, to.day);
  const moved = byDays(dates, days, timeZone);
  const result = from.minute === null || to.minute === null ? moved : toMinute(dates, moved, from, to, timeZone);
  return wrongDateFields(result).length === 0 ? result : null;
}

/** Whether both are at the same time. The zone in which a time was entered does not count. */
export const isSameTime = (a: TaskDates, b: TaskDates): boolean =>
  a.dueDate === b.dueDate &&
  a.startDate === b.startDate &&
  a.dueAt?.getTime() === b.dueAt?.getTime() &&
  a.startAt?.getTime() === b.startAt?.getTime();

/** On another day, a task keeps the time on the clock. If the clocks skip that, it is moved as in the date picker. */
function byDays(dates: TaskDates, days: number, timeZone: string): TaskDates {
  const { dueDate, startDate } = dates;
  if (days === 0) return dates;
  if (dueDate) return { ...dates, dueDate: addDays(dueDate, days), startDate: startDate && addDays(startDate, days) };
  const begin = dates.startAt ?? dates.dueAt;
  if (!begin) return dates;
  const { date, time } = instantToLocal(begin, timeZone);
  return beginningAt(dates, localToInstant({ date: addDays(date, days), time }, timeZone).instant.getTime(), timeZone);
}

/** `kept` has the time that the task has now. Close to that it stays, even if that is between two steps. */
function toMinute(dates: TaskDates, kept: TaskDates, from: Spot, to: Spot, timeZone: string): TaskDates {
  const [begin, keptBegin] = [dates.startAt ?? dates.dueAt, kept.startAt ?? kept.dueAt];
  if (!dates.dueAt || !begin || !keptBegin) return kept;
  const before = rangeOfDays(from.day, from.day, timeZone);
  const { start, end } = rangeOfDays(to.day, to.day, timeZone);
  /** Before the day, for a task over midnight that is taken on its second day. */
  const beginMinute = (begin.getTime() - before.start.getTime()) / MINUTE;
  const minute = beginMinute + (to.minute ?? 0) - (from.minute ?? 0);
  if (Math.abs(minute - (keptBegin.getTime() - start.getTime()) / MINUTE) < STEP / 2) return kept;

  const length = (dates.dueAt.getTime() - begin.getTime()) / MINUTE;
  // Some of it stays on the day where the pointer is.
  const first = beginMinute < 0 ? Math.floor((STEP - length) / STEP) * STEP : 0;
  const last = (end.getTime() - start.getTime()) / MINUTE - STEP;
  const step = Math.min(Math.max(Math.round(minute / STEP) * STEP, first), last);
  return beginningAt(dates, start.getTime() + step * MINUTE, timeZone);
}

function beginningAt({ dueAt, startAt }: TaskDates, begin: number, timeZone: string): TaskDates {
  const length = dueAt && startAt ? dueAt.getTime() - startAt.getTime() : 0;
  return { ...NO_DATES, dueAt: new Date(begin + length), startAt: startAt && new Date(begin), timeZone };
}
