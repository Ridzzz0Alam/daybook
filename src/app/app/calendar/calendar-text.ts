import { daysBetween, type LocalDate } from "@/lib/dates/local-date";
import { todayIn } from "@/lib/dates/zoned";
import { type DayRange, daysOf, isOverdue } from "@/modules/tasks/domain/calendar";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import { type DateContext, dayName, formatDate, formatDates, timeText, timeWithOffset, weekdayText } from "../dates/date-text";
import { PRIORITY_NAMES } from "../tasks/task-parts";
import type { StoredTask } from "../tasks/store/task-state";
import type { CalendarViewName } from "./address";
import type { Hour } from "./days/day-hours";

/** `spoken` is for a screen reader. */
type Text = { text: string; spoken: string };

const yearOf = (date: LocalDate) => date.slice(0, 4);

/** Both ends of a range. The first has its year only if that is not the year of the last. */
const endsOf = ({ from, to }: DayRange, month: "short" | "long", hasYear: boolean, locale: string): [string, string] => {
  const format = (date: LocalDate, isWithYear: boolean) =>
    formatDate(date, locale, { day: "numeric", month, year: isWithYear ? "numeric" : undefined });
  return [format(from, yearOf(from) !== yearOf(to)), format(to, hasYear)];
};

/** "3 Mar – 1 Apr", with the year if not all of it is in this one. */
export function rangeText(range: DayRange, { now, timeZone, locale }: DateContext): string {
  const thisYear = yearOf(todayIn(now, timeZone));
  const hasYear = yearOf(range.from) !== thisYear || yearOf(range.to) !== thisYear;
  return endsOf(range, "short", hasYear, locale).join(" – ");
}

/** "3 March to 1 April 2027" */
export function fullRangeText(range: DayRange, { locale }: DateContext): string {
  const [from, to] = endsOf(range, "long", true, locale);
  return range.from === range.to ? to : `${from} to ${to}`;
}

/** "Thursday 4 March 2027" */
export const fullDate = (day: LocalDate, { locale }: DateContext): string =>
  formatDate(day, locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** The number of a day in a month, with the month where the next one begins. */
export const dayNumber = (day: LocalDate, isOutside: boolean, { locale }: DateContext): string =>
  isOutside && day.endsWith("-01")
    ? formatDate(day, locale, { day: "numeric", month: "short" })
    : String(Number(day.slice(8)));

export const taskCount = (count: number): string => `${count || "no"} ${count === 1 ? "task" : "tasks"}`;

/**
 * "Today · Thu 4 Mar". The number of tasks is only in `spoken`, because it looks different,
 * and is left out while it is not known.
 */
export function dayHeading(day: LocalDate, count: number | null, context: DateContext): Text {
  const name = dayName(day, todayIn(context.now, context.timeZone));
  const date = weekdayText({ ...NO_DATES, dueDate: day }, context);
  return {
    text: name ? `${name} · ${date}` : date,
    spoken: [name, fullDate(day, context), count !== null && taskCount(count)].filter(Boolean).join(", "),
  };
}

const VIEW_NAMES: Record<CalendarViewName, string> = {
  agenda: "Agenda",
  month: "Month",
  week: "Week",
  "three-days": "Three days",
  day: "Day",
  timeline: "Timeline",
};

export type RangeTitle = Text & {
  /** For narrow screens. */
  short: string;
};

/** The heading of a view. `day` is any day of the month, and `range` the days of the other views. */
export function rangeTitle(view: CalendarViewName, day: LocalDate, range: DayRange, context: DateContext): RangeTitle {
  const { locale } = context;
  if (view === "agenda") {
    const text = rangeText(range, context);
    return { text, short: text, spoken: fullRangeText(range, context) };
  }
  if (view === "month") {
    const text = formatDate(day, locale, { month: "long", year: "numeric" });
    return { text, short: text, spoken: text };
  }
  if (view !== "day") {
    const text = formatDates(range.from, range.to, locale, { day: "numeric", month: "short", year: "numeric" });
    return { text, short: text, spoken: fullRangeText(range, context) };
  }
  const withWeekday = (weekday: "long" | "short") =>
    formatDate(day, locale, { weekday, day: "numeric", month: "short", year: "numeric" });
  return { text: withWeekday("long"), short: withWeekday("short"), spoken: fullDate(day, context) };
}

/** What a screen reader hears when the range changes, and with it the view if that is another one. */
export const announcement = (view: CalendarViewName, { spoken }: RangeTitle, isOtherView: boolean): string =>
  `${isOtherView ? `${VIEW_NAMES[view]} view, ` : ""}${spoken}.`;

/** What the clocks show when an hour begins, with the offset if they show that twice on this day. */
export const hourText = ({ at, isRepeated }: Hour, context: DateContext): string =>
  isRepeated ? timeWithOffset(at, context) : timeText(at, context);

/** When a task is on one of its days: "All day", "17:00", "14:00–15:00", or where a longer one goes on. */
export function timeOnDay(task: TaskDates, day: LocalDate, context: DateContext): Text {
  const { dueAt, startAt } = task;
  const days = daysOf(task, context.timeZone);
  if (!days) throw new Error("A task in the calendar has no date");
  const same = (text: string): Text => ({ text, spoken: text });
  if (!dueAt) {
    if (days.from === days.to) return same("All day");
    return same(`All day · Day ${daysBetween(days.from, day) + 1} of ${daysBetween(days.from, days.to) + 1}`);
  }

  const due = timeText(dueAt, context);
  if (!startAt || startAt.getTime() === dueAt.getTime()) return same(due);
  const start = timeText(startAt, context);
  if (days.from === days.to) return { text: `${start}–${due}`, spoken: `${start} to ${due}` };
  const fullDue = weekdayText({ ...NO_DATES, dueAt }, context);
  const fullStart = weekdayText({ ...NO_DATES, dueAt: startAt }, context);
  if (day === days.from) return { text: `${start} →`, spoken: `${start}, continues to ${fullDue}` };
  if (day === days.to) return { text: `→ ${due}`, spoken: `Ends at ${due}, started ${fullStart}` };
  return { text: "All day · continues", spoken: `Continues from ${fullStart} to ${fullDue}` };
}

/** Where a dragged task would be: "Fri 5 Mar, 14:15–15:15", "Fri 5 Mar – Sun 7 Mar". */
export function placeText(dates: TaskDates, context: DateContext): string {
  const { startDate, startAt, dueDate, dueAt } = dates;
  const due = weekdayText(dates, context);
  const start = weekdayText({ ...NO_DATES, dueDate: startDate, dueAt: startAt }, context);
  if (!start || start === due) return due;
  const days = daysOf(dates, context.timeZone);
  return !dueDate && dueAt && days?.from === days?.to ? `${start}–${timeText(dueAt, context)}` : `${start} – ${due}`;
}

/** "Continues to Saturday 6 March", for an all-day task that goes on after this day. The time of a timed one says it already. */
export function continuesText(task: TaskDates, day: LocalDate, { timeZone, locale }: DateContext): string | null {
  const days = daysOf(task, timeZone);
  if (task.dueAt || !days || days.to <= day) return null;
  return `Continues to ${formatDate(days.to, locale, { weekday: "long", day: "numeric", month: "long" })}`;
}

/** "Tuesday 2 March 2027", or "from Thursday 4 March to Saturday 6 March 2027", for a bar of the timeline. */
export function barDates({ from, to }: DayRange, context: DateContext): string {
  if (from === to) return fullDate(to, context);
  const year = yearOf(from) === yearOf(to) ? undefined : "numeric";
  const start = formatDate(from, context.locale, { weekday: "long", day: "numeric", month: "long", year });
  return `from ${start} to ${fullDate(to, context)}`;
}

/** What a screen reader hears after the title of a task. `when` says when it is, or that it is overdue. */
export const describeTask = (when: string, task: StoredTask, listName: string | undefined): string =>
  [
    when,
    task.completedAt && "Completed",
    isRepeating(task) && "Repeating",
    listName && `List: ${listName}`,
    task.priority > 0 && `Priority: ${PRIORITY_NAMES[task.priority]}`,
  ]
    .filter(Boolean)
    .join(", ");

/** What a day shows of the time of a task, and what a screen reader hears after its title. */
export function taskOnDay(task: StoredTask, day: LocalDate, listName: string | undefined, context: DateContext) {
  const { text, spoken } = timeOnDay(task, day, context);
  const isLate = isOverdue(task, context);
  return {
    time: isLate ? `Overdue · ${text}` : text,
    isLate,
    description: describeTask(isLate ? `Overdue, ${spoken}` : spoken, task, listName),
  };
}
