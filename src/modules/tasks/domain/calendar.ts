import { z } from "zod";
import { addDays, daysBetween, isValidDate, type LocalDate } from "@/lib/dates/local-date";
import { instantToLocal, startOfDay, todayIn } from "@/lib/dates/zoned";
import type { StoredRepeat } from "./repeats";
import type { TaskDates } from "./schedule";
import type { ListedTask } from "./tasks";

/*
 * Which tasks a calendar shows on which day, and in what order. The service and the browser both use this, so that a task
 * that was just changed is where the server would put it.
 */

/** The most days that can be asked for at once: a leap year. */
export const MAX_DAYS = 366;

/** Both ends are in the range. */
export type DayRange = { from: LocalDate; to: LocalDate };

// Without `abort`, the check of both together would run on a date that does not exist.
const daySchema = z.string().refine(isValidDate, { abort: true });

export const dayRangeSchema = z
  .object({ from: daySchema, to: daySchema })
  .refine(({ from, to }) => from <= to && daysBetween(from, to) < MAX_DAYS, { path: ["to"] });

/** Tasks with the zone that decided on which days they are. */
export type CalendarTasks = { tasks: ListedTask[]; timeZone: string };

/** The same for some days, with what the browser needs to work out later occurrences of repeating tasks. */
export type CalendarDays = CalendarTasks & {
  /** Repeating tasks that are not on these days themselves, but may have later occurrences there. */
  repeating: ListedTask[];
  /** By the id of the task, for those in `tasks` and in `repeating`. */
  repeats: Record<string, StoredRepeat>;
};

type DatedTask = TaskDates & { id: string };
type Clock = { now: Date; timeZone: string };

/**
 * The first and the last day that a task is on, in this zone. Nothing without a due date. A task with a start that is due
 * just as a day begins takes none of that day, so it ends with the one before.
 */
export function daysOf({ dueDate, dueAt, startDate, startAt }: TaskDates, timeZone: string): DayRange | null {
  if (dueDate) return { from: startDate ?? dueDate, to: dueDate };
  if (!dueAt) return null;
  if (!startAt || startAt >= dueAt) {
    const day = instantToLocal(dueAt, timeZone).date;
    return { from: day, to: day };
  }
  const lastMoment = new Date(dueAt.getTime() - 1);
  return { from: instantToLocal(startAt, timeZone).date, to: instantToLocal(lastMoment, timeZone).date };
}

/** Whether a task is on any of these days. */
export function isOnDays(dates: TaskDates, range: DayRange, timeZone: string): boolean {
  const days = daysOf(dates, timeZone);
  return days !== null && days.from <= range.to && days.to >= range.from;
}

/** Text keys compare faster than the fields one by one. ISO dates and UUIDs sort as text. */
function sortBy<Item>(items: Item[], keyOf: (item: Item) => string): Item[] {
  return items
    .map((item) => ({ item, key: keyOf(item) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .map(({ item }) => item);
}

/**
 * All-day tasks first: those of several days by their start, then the others. Timed tasks follow by when they start on
 * this day, or by when they are due if they have no start.
 */
function keyOnDay(day: LocalDate, timeZone: string): (task: DatedTask) => string {
  const dayStart = startOfDay(day, timeZone);
  return ({ id, dueDate, dueAt, startDate, startAt }) => {
    if (!dueAt) return startDate && dueDate && startDate < dueDate ? `0 ${startDate} ${id}` : `1 ${id}`;
    const from = startAt ?? dueAt;
    return `2 ${(from < dayStart ? dayStart : from).toISOString()} ${dueAt.toISOString()} ${id}`;
  };
}

/** The days in the range that have tasks, in order. A task of several days is on each of them. */
export function tasksByDay<Task extends DatedTask>(
  tasks: Iterable<Task>,
  { from, to }: DayRange,
  timeZone: string,
): { day: LocalDate; tasks: Task[] }[] {
  const byDay = new Map<LocalDate, Task[]>();
  for (const task of tasks) {
    const days = daysOf(task, timeZone);
    if (!days) continue;
    const last = days.to < to ? days.to : to;
    for (let day = days.from > from ? days.from : from; day <= last; day = addDays(day, 1)) {
      const others = byDay.get(day);
      if (others) others.push(task);
      else byDay.set(day, [task]);
    }
  }
  return sortBy([...byDay], ([day]) => day).map(([day, onDay]) => ({
    day,
    tasks: sortBy(onDay, keyOnDay(day, timeZone)),
  }));
}

/** An open task is overdue once its day has ended for the user, or from the minute at which it is due: `now` may leave out the seconds. */
export function isOverdue(task: TaskDates & { completedAt: Date | null }, { now, timeZone }: Clock): boolean {
  if (task.completedAt) return false;
  if (task.dueAt) return task.dueAt <= now;
  return task.dueDate !== null && task.dueDate < todayIn(now, timeZone);
}

/** The overdue ones among these tasks, the oldest date first. On the same day, all-day tasks come before timed ones. */
export function overdueTasks<Task extends DatedTask & { completedAt: Date | null }>(
  tasks: Iterable<Task>,
  clock: Clock,
): Task[] {
  return sortBy(
    [...tasks].filter((task) => isOverdue(task, clock)),
    (task) => `${daysOf(task, clock.timeZone)?.to} ${task.dueAt?.toISOString() ?? ""} ${task.id}`,
  );
}
