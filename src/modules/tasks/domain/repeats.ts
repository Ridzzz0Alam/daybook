import { addDays, daysBetween, type LocalDate } from "@/lib/dates/local-date";
import { instantToLocal, localToInstant, type LocalTime } from "@/lib/dates/zoned";
import { firstFittingDate, firstOccurrenceFrom, isOccurrence, type Repeat } from "@/modules/recurrence/domain/occurrences";
import type { RepeatRule } from "@/modules/recurrence/domain/rule";
import { parseRule } from "@/modules/recurrence/domain/rule-text";
import { NO_DATES, type TaskDates } from "./schedule";

/*
 * What happens to the occurrences of a repeating task (ADR 0014). An occurrence is identified by its original date, the
 * one that the rule gave it. Which one is current goes by the date it has now.
 */

/** An occurrence that is not as the rule says. Only a moved one has dates. */
export type TouchedOccurrence = TaskDates & { originalDate: LocalDate; state: "moved" | "skipped" | "completed" };

/**
 * What the dates of an occurrence have besides its day, unless it was moved. An all-day task has no `clockTime`,
 * `timeZone` and `startTime`, and a task without a start no `startDaysBefore` and `startTime`. The times are those on
 * the clock, so a day on which the clocks skip one does not change the days after it.
 */
export type Shape = {
  clockTime: LocalTime | null;
  timeZone: string | null;
  startDaysBefore: number | null;
  startTime: LocalTime | null;
};

/** What the database has about a repeating task, besides the dates on its row. */
export type StoredRepeat = Shape & {
  /** RFC 5545 text, as `writeRule` gives it. */
  rule: string;
  startsOn: LocalDate;
  repeatsFrom: LocalDate;
  /** The original date of the current occurrence. */
  occurrenceDate: LocalDate;
  touched: TouchedOccurrence[];
};

/**
 * Occurrences from before `repeatsFrom` are over, except those that were moved: these are open as long as they are in
 * `touched`. Without that, one that was moved past others would need a record of each of them.
 */
export type Series = Pick<StoredRepeat, "repeatsFrom" | "touched"> & { repeat: Repeat; shape: Shape };

export type Occurrence = { originalDate: LocalDate; dates: TaskDates };

/** The day it is for the user, and the zone that says so. */
export type Today = { date: LocalDate; timeZone: string };

/** Reads what is stored. The dates on the task's row are not in it: they can be those of a moved occurrence. */
export function seriesOf({ rule, startsOn, repeatsFrom, touched, ...stored }: StoredRepeat): Series {
  const parsed = parseRule(rule);
  if (!parsed.ok) throw new Error(`A stored rule cannot be read: ${rule}`);
  const { clockTime, timeZone, startDaysBefore, startTime } = stored;
  const shape = { clockTime, timeZone, startDaysBefore, startTime };
  return { repeat: { rule: parsed.rule, startsOn }, repeatsFrom, shape, touched };
}

/** The dates of an occurrence that was not moved. */
function datesOn({ clockTime, timeZone, startDaysBefore, startTime }: Shape, date: LocalDate): TaskDates {
  const startDate = startDaysBefore === null ? null : addDays(date, -startDaysBefore);
  if (!clockTime || !timeZone) return { ...NO_DATES, dueDate: date, startDate };
  const dueAt = localToInstant({ date, time: clockTime }, timeZone).instant;
  const startAt = startDate && startTime ? localToInstant({ date: startDate, time: startTime }, timeZone).instant : null;
  // A start in the gap when the clocks change moves forward, and so could pass a due time just after the gap.
  return { ...NO_DATES, dueAt, startAt: startAt && startAt > dueAt ? dueAt : startAt, timeZone };
}

/**
 * How a task with these dates begins to repeat. Its due date moves to the first one that fits the rule, and its start
 * with it. Nothing if the rule has no date from there on.
 */
export function startOfRepeat(
  rule: RepeatRule,
  dates: TaskDates,
): { startsOn: LocalDate; shape: Shape; dates: TaskDates } | null {
  const { dueDate, dueAt, startDate, startAt, timeZone } = dates;
  const due = dueAt && timeZone ? instantToLocal(dueAt, timeZone) : null;
  const start = startAt && timeZone ? instantToLocal(startAt, timeZone) : null;
  const dueOn = due?.date ?? dueDate;
  const startOn = start?.date ?? startDate;
  const startsOn = dueOn && firstFittingDate(rule, dueOn);
  // The rule can end before that date.
  if (!startsOn || !isOccurrence({ rule, startsOn }, startsOn)) return null;
  const shape = {
    clockTime: due?.time ?? null,
    timeZone,
    startDaysBefore: startOn ? daysBetween(startOn, dueOn) : null,
    startTime: start?.time ?? null,
  };
  return { startsOn, shape, dates: datesOn(shape, startsOn) };
}

/** `over` is completed, skipped or passed over. `unknown` is a date that the rule does not give. */
export function findOccurrence(series: Series, originalDate: LocalDate): Occurrence | "over" | "unknown" {
  const touched = series.touched.find((each) => each.originalDate === originalDate);
  if (touched) return touched.state === "moved" ? movedOccurrence(touched) : "over";
  if (!isOccurrence(series.repeat, originalDate)) return "unknown";
  return originalDate < series.repeatsFrom ? "over" : { originalDate, dates: datesOn(series.shape, originalDate) };
}

function movedOccurrence({ originalDate, dueDate, dueAt, startDate, startAt, timeZone }: TouchedOccurrence): Occurrence {
  return { originalDate, dates: { dueDate, dueAt, startDate, startAt, timeZone } };
}

/** The touched occurrences after one of them was completed or skipped. For one that is not the current one, this is all. */
export function withOver(
  { touched }: Series,
  originalDate: LocalDate,
  state: "skipped" | "completed",
): TouchedOccurrence[] {
  return [...touched.filter((each) => each.originalDate !== originalDate), { ...NO_DATES, originalDate, state }];
}

/**
 * Completes or skips the current occurrence. `next` is the open one with the earliest date that is not before today, or
 * `null` if nothing is left. Those before today are passed over, and what no longer matters is left out of `touched`.
 */
export function moveOn(
  series: Series,
  originalDate: LocalDate,
  state: "skipped" | "completed",
  today: Today,
): { next: Occurrence | null; repeatsFrom: LocalDate; touched: TouchedOccurrence[] } {
  const all = withOver(series, originalDate, state);
  const { repeatsFrom, occurrence } = nextByRule({ ...series, touched: all }, today);
  const isOpen = (each: TouchedOccurrence) => each.state === "moved" && !isBefore(each, today);

  const touched = all.flatMap((each): TouchedOccurrence[] => {
    if (isOpen(each)) return [each];
    if (each.originalDate < repeatsFrom) return [];
    // Moved to an earlier day and missed there. Without a record, it would come back on its original date.
    return [each.state === "moved" ? { ...NO_DATES, originalDate: each.originalDate, state: "skipped" } : each];
  });
  const open = [...touched.filter(isOpen).map(movedOccurrence), ...(occurrence ? [occurrence] : [])];
  const key = (each: Occurrence) => orderKey(each, today.timeZone);
  const next = open.reduce<Occurrence | null>((a, b) => (a && key(a) <= key(b) ? a : b), null);
  return { next, repeatsFrom, touched };
}

/** The first untouched occurrence that is not before today. From `repeatsFrom` on, no untouched one was passed over. */
function nextByRule(series: Series, today: Today): { repeatsFrom: LocalDate; occurrence: Occurrence | null } {
  // A timed task can be in a zone where the date is up to two days behind that of the user.
  const earliest = addDays(today.date, -2);
  let from = series.repeatsFrom > earliest ? series.repeatsFrom : earliest;
  for (;;) {
    const date = firstOccurrenceFrom(series.repeat, from);
    if (!date) return { repeatsFrom: from, occurrence: null };
    const dates = datesOn(series.shape, date);
    const isTouched = series.touched.some((each) => each.originalDate === date);
    if (!isTouched && !isBefore(dates, today)) return { repeatsFrom: date, occurrence: { originalDate: date, dates } };
    from = addDays(date, 1);
  }
}

function dayOf({ dueDate, dueAt }: TaskDates, timeZone: string): LocalDate {
  if (dueAt) return instantToLocal(dueAt, timeZone).date;
  if (!dueDate) throw new Error("An occurrence has no date");
  return dueDate;
}

const isBefore = (dates: TaskDates, today: Today) => dayOf(dates, today.timeZone) < today.date;

/** Sorts by day, all-day before timed, then time. Two at the same time keep the order of the rule. */
const orderKey = ({ originalDate, dates }: Occurrence, timeZone: string) =>
  `${dayOf(dates, timeZone)} ${dates.dueAt?.toISOString() ?? ""} ${originalDate}`;
