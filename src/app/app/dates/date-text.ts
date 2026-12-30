import { addDays, type LocalDate } from "@/lib/dates/local-date";
import { instantToLocal, todayIn } from "@/lib/dates/zoned";
import type { WeekStart } from "@/modules/settings/domain/settings";
import { isOverdue } from "@/modules/tasks/domain/calendar";
import type { TaskDates } from "@/modules/tasks/domain/schedule";

/** What the texts of dates depend on. The zone and the week start are those in the user's settings. */
export type DateContext = { now: Date; timeZone: string; weekStart: WeekStart; locale: string };

const FALLBACK_LOCALE = "en-GB";

/** The language that the browser asks for first, which is the one it formats dates in. */
export function preferredLocale(acceptLanguage: string | null): string {
  const first = acceptLanguage?.split(/[,;]/)[0]?.trim() ?? "";
  try {
    return Intl.DateTimeFormat.supportedLocalesOf(first)[0] ?? FALLBACK_LOCALE;
  } catch {
    return FALLBACK_LOCALE;
  }
}

const formats = new Map<string, Intl.DateTimeFormat>();

/** Making one takes far longer than using it, and a calendar needs the same few for hundreds of tasks. */
function formatIn(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify([locale, options]);
  const known = formats.get(key);
  if (known) return known;
  const format = new Intl.DateTimeFormat(locale, options);
  formats.set(key, format);
  return format;
}

/** A calendar date has no zone. As noon in UTC, shown in UTC, it cannot become another day. */
export const formatDate = (date: LocalDate, locale: string, options: Intl.DateTimeFormatOptions): string =>
  formatIn(locale, { ...options, timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));

/** "1 – 7 Mar 2027": both ends, with what they share only once. */
export const formatDates = (from: LocalDate, to: LocalDate, locale: string, options: Intl.DateTimeFormatOptions): string =>
  formatIn(locale, { ...options, timeZone: "UTC" })
    .formatRange(new Date(`${from}T12:00:00Z`), new Date(`${to}T12:00:00Z`))
    // Browsers have different kinds of spaces around the dash.
    .replace(/\s/g, " ");

/** Nothing for a day that has no name of its own. */
export function dayName(date: LocalDate, today: LocalDate): "Today" | "Tomorrow" | "Yesterday" | null {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  return date === addDays(today, -1) ? "Yesterday" : null;
}

/** "Today", "Tomorrow", "Yesterday", or a short date, with the year if it is not this one. */
function dayText(date: LocalDate, today: LocalDate, locale: string): string {
  const name = dayName(date, today);
  if (name) return name;
  const year = date.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric";
  return formatDate(date, locale, { day: "numeric", month: "short", year });
}

export const timeText = (at: Date, { timeZone, locale }: DateContext): string =>
  formatIn(locale, { timeStyle: "short", timeZone }).format(at);

/** "02:00 GMT+1", for a time that happens twice on one day. */
export function timeWithOffset(at: Date, context: DateContext): string {
  const { timeZone, locale } = context;
  const parts = formatIn(locale, { timeZoneName: "shortOffset", timeZone }).formatToParts(at);
  return `${timeText(at, context)} ${parts.find(({ type }) => type === "timeZoneName")?.value ?? ""}`.trim();
}

type Point = { date: LocalDate; text: string };

function pointOf(date: LocalDate | null, at: Date | null, context: DateContext): Point | null {
  const { now, timeZone, locale } = context;
  const today = todayIn(now, timeZone);
  if (date) return { date, text: dayText(date, today, locale) };
  if (!at) return null;
  const day = instantToLocal(at, timeZone).date;
  return { date: day, text: `${dayText(day, today, locale)}, ${timeText(at, context)}` };
}

/** When something is due, without "Today" and the like: "Thu 4 Mar, 17:00", or with `isFull` the whole month and the year. */
export function weekdayText({ dueDate, dueAt }: TaskDates, context: DateContext, isFull = false): string {
  const { now, timeZone, locale } = context;
  const date = dueAt ? instantToLocal(dueAt, timeZone).date : dueDate;
  if (!date) return "";
  const isThisYear = date.slice(0, 4) === todayIn(now, timeZone).slice(0, 4);
  const day = formatDate(date, locale, {
    weekday: "short",
    day: "numeric",
    month: isFull ? "long" : "short",
    year: isFull || !isThisYear ? "numeric" : undefined,
  });
  return dueAt ? `${day}, ${timeText(dueAt, context)}` : day;
}

export type DueText = { text: string; look: "overdue" | "today" | "plain" };

type Due = TaskDates & { completedAt: Date | null };

/** The last answer for a task. One that did not change is the same object, and a long agenda shows a thousand of them after every change. */
const dueTexts = new WeakMap<Due, { now: number; timeZone: string; locale: string; text: DueText | null }>();

/** When a task is due, as rows, cards and the detail show it. `null` without a due date. */
export function dueText(task: Due, context: DateContext): DueText | null {
  const { timeZone, locale } = context;
  const now = context.now.getTime();
  const known = dueTexts.get(task);
  if (known?.now === now && known.timeZone === timeZone && known.locale === locale) return known.text;
  const text = makeDueText(task, context);
  dueTexts.set(task, { now, timeZone, locale, text });
  return text;
}

function makeDueText(task: Due, context: DateContext): DueText | null {
  const due = pointOf(task.dueDate, task.dueAt, context);
  if (!due) return null;
  if (task.completedAt) return { text: due.text, look: "plain" };
  if (isOverdue(task, context)) return { text: `Overdue · ${due.text}`, look: "overdue" };
  return { text: due.text, look: due.date === todayIn(context.now, context.timeZone) ? "today" : "plain" };
}

/** When something is due, without saying whether that has passed. */
export const plainDueText = (dates: TaskDates, context: DateContext): string | null =>
  pointOf(dates.dueDate, dates.dueAt, context)?.text ?? null;

/** A time in the middle of a sentence: "today, 14:05". */
export const momentText = (at: Date, context: DateContext): string =>
  (pointOf(null, at, context)?.text ?? "").replace(/^(Today|Tomorrow|Yesterday)/, (name) => name.toLowerCase());

export const startText = (task: TaskDates, context: DateContext): string | null =>
  pointOf(task.startDate, task.startAt, context)?.text ?? null;
