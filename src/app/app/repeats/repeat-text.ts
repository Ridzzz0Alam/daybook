import type { LocalDate } from "@/lib/dates/local-date";
import { todayIn } from "@/lib/dates/zoned";
import type { Repeat } from "@/modules/recurrence/domain/occurrences";
import { describeRule } from "@/modules/recurrence/domain/rule-words";
import { openOccurrencesFrom } from "@/modules/tasks/domain/later-occurrences";
import { dayOf, type Occurrence, seriesOf, type StoredRepeat } from "@/modules/tasks/domain/repeats";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import { type DateContext, timeText, weekdayText } from "../dates/date-text";

/** "every week on Thursday", for the middle of a sentence. */
export function ruleText(repeat: Repeat): string {
  const words = describeRule(repeat);
  return words.charAt(0).toLowerCase() + words.slice(1);
}

export const repeatsMessage = (title: string, repeat: Repeat): string => `“${title}” repeats ${ruleText(repeat)}.`;

/** A time has a comma before it, so then the dates need more than one between them. */
export const dateList = (dates: TaskDates[], context: DateContext): string =>
  dates.map((each) => weekdayText(each, context)).join(dates.some(({ dueAt }) => dueAt) ? "; " : ", ");

type Task = TaskDates & { completedAt: Date | null };

function nextText(task: Task, context: DateContext): string {
  const { now, timeZone } = context;
  const today = todayIn(now, timeZone);
  if (dayOf(task, timeZone) !== today) return weekdayText(task, context);
  return task.dueAt ? `Today, ${timeText(task.dueAt, context)}` : "Today";
}

/** `after` is the task with its next date. If `isLater`, the occurrence was not the current one, so that date is no news. */
export function completedMessage(title: string, dates: TaskDates, after: Task, isLater: boolean, context: DateContext): string {
  if (after.completedAt) return `Completed “${title}”. It was the last one.`;
  if (isLater) return `Completed “${title}” for ${weekdayText(dates, context)}.`;
  return `Completed “${title}”. Next: ${nextText(after, context)}.`;
}

export function skippedMessage(title: string, dates: TaskDates, after: Task, isLater: boolean, context: DateContext): string {
  const skipped = `Skipped ${weekdayText(dates, context)}.`;
  if (after.completedAt) return `${skipped} It was the last one, so “${title}” is completed.`;
  return isLater ? skipped : `${skipped} Next: ${nextText(after, context)}.`;
}

export const dueAgainMessage = (title: string, dates: TaskDates, context: DateContext): string =>
  `“${title}” is due ${weekdayText(dates, context)} again.`;

/** After dragging. A task with a start is where that is. */
export const draggedMessage = (title: string, { startDate, startAt, dueDate, dueAt }: TaskDates, context: DateContext): string =>
  `Moved “${title}” to ${weekdayText({ ...NO_DATES, dueDate: startDate ?? dueDate, dueAt: startAt ?? dueAt }, context)}.`;

export const splitMessage = (title: string, last: TaskDates, first: TaskDates, context: DateContext): string =>
  `“${title}” now has two tasks: one until ${weekdayText(last, context)}, and one from ${weekdayText(first, context)} on.`;

export const changedFromMessage = (title: string, dates: TaskDates, context: DateContext): string =>
  `“${title}” changed from ${weekdayText(dates, context)} on.`;

/** `next` is the task if it shows another occurrence now, which is not the one that moved. */
export const movedMessage = (from: TaskDates, to: TaskDates, next: Task | null, context: DateContext): string =>
  `Only ${weekdayText(from, context)} moved, to ${weekdayText(to, context)}.${next ? ` Next: ${nextText(next, context)}.` : ""}`;

export const endsMessage = (title: string, last: TaskDates, context: DateContext): string =>
  `“${title}” ends on ${weekdayText(last, context)}.`;

/** The dates of a preview. */
export const previewText = (dates: TaskDates[], context: DateContext): string =>
  `Next dates: ${dateList(dates, context)}${dates.length < 3 ? ". Then it ends." : ""}`;

/** The two dates after an occurrence, for the task detail. Missed ones do not count: completing this one passes them over. */
export function nextDatesText(
  stored: StoredRepeat,
  after: Occurrence,
  { today, ...context }: DateContext & { today: LocalDate },
): string {
  const next = openOccurrencesFrom(seriesOf(stored), { count: 2, timeZone: context.timeZone, after, today });
  if (next.length === 0) return "This is the last one.";
  return `Next: ${dateList(next.map(({ dates }) => dates), context)}`;
}
