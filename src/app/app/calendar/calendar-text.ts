import { daysBetween, type LocalDate } from "@/lib/dates/local-date";
import { todayIn } from "@/lib/dates/zoned";
import { type DayRange, daysOf } from "@/modules/tasks/domain/calendar";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import { type DateContext, dayName, formatDate, timeText, weekdayText } from "../dates/date-text";
import { PRIORITY_NAMES } from "../tasks/task-parts";
import type { StoredTask } from "../tasks/task-state";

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
export const fullRangeText = (range: DayRange, { locale }: DateContext): string =>
  endsOf(range, "long", true, locale).join(" to ");

/** "Today · Thu 4 Mar". The number of tasks is only in `spoken`, because it looks different. */
export function dayHeading(day: LocalDate, count: number, context: DateContext): Text {
  const name = dayName(day, todayIn(context.now, context.timeZone));
  const date = weekdayText({ ...NO_DATES, dueDate: day }, context);
  const fullDate = formatDate(day, context.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const tasks = `${count} ${count === 1 ? "task" : "tasks"}`;
  return {
    text: name ? `${name} · ${date}` : date,
    spoken: [name, fullDate, tasks].filter(Boolean).join(", "),
  };
}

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

/** What a screen reader hears after the title of a task. `when` says when it is, or that it is overdue. */
export const describeTask = (when: string, { completedAt, priority }: StoredTask, listName: string | undefined): string =>
  [
    when,
    completedAt && "Completed",
    listName && `List: ${listName}`,
    priority > 0 && `Priority: ${PRIORITY_NAMES[priority]}`,
  ]
    .filter(Boolean)
    .join(", ");
