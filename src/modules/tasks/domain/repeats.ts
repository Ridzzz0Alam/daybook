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

/** What the database has about a repeating task, besides the dates on its row. */
export type StoredRepeat = {
  /** RFC 5545 text, as `writeRule` gives it. */
  rule: string;
  startsOn: LocalDate;
  /** `null` for an all-day task. */
  clockTime: LocalTime | null;
  repeatsFrom: LocalDate;
  /** The original date of the current occurrence. */
  occurrenceDate: LocalDate;
  touched: TouchedOccurrence[];
};

/** What the dates of an occurrence have besides its day. */
type Shape = {
  clock: { time: LocalTime; timeZone: string } | null;
  start: { daysBefore: number; time: LocalTime } | null;
};

/**
 * Occurrences from before `repeatsFrom` are over, except those that were moved: these are open as long as they are in
 * `touched`. Without that, one that was moved past others would need a record of each of them.
 */
export type Series = { repeat: Repeat; repeatsFrom: LocalDate; shape: Shape; touched: TouchedOccurrence[] };

export type Occurrence = { originalDate: LocalDate; dates: TaskDates };

/** The day it is for the user, and the zone that says so. */
export type Today = { date: LocalDate; timeZone: string };

/** Reads what is stored. `dates` are those on the task's row: the start and the zone are nowhere else. */
export function seriesOf(stored: StoredRepeat, dates: TaskDates): Series {
  const parsed = parseRule(stored.rule);
  if (!parsed.ok) throw new Error(`A stored rule cannot be read: ${stored.rule}`);
  return {
    repeat: { rule: parsed.rule, startsOn: stored.startsOn },
    repeatsFrom: stored.repeatsFrom,
    shape: shapeOf(dates, stored.clockTime),
    touched: stored.touched,
  };
}

function shapeOf(dates: TaskDates, clockTime: LocalTime | null): Shape {
  const { dueDate, dueAt, startDate, startAt, timeZone } = dates;
  if (clockTime !== null && timeZone === null) throw new Error("A timed repeating task has no time zone");
  const clock = clockTime !== null && timeZone !== null ? { time: clockTime, timeZone } : null;
  if (dueDate && startDate) return { clock, start: { daysBefore: daysBetween(startDate, dueDate), time: "00:00" } };
  if (dueAt && startAt && timeZone) {
    const start = instantToLocal(startAt, timeZone);
    return { clock, start: { daysBefore: daysBetween(start.date, instantToLocal(dueAt, timeZone).date), time: start.time } };
  }
  return { clock, start: null };
}

/** The dates of an occurrence that was not moved. */
function datesOn({ clock, start }: Shape, date: LocalDate): TaskDates {
  const startDate = start && addDays(date, -start.daysBefore);
  if (!clock) return { ...NO_DATES, dueDate: date, startDate };
  const dueAt = localToInstant({ date, time: clock.time }, clock.timeZone).instant;
  const startAt = start && startDate ? localToInstant({ date: startDate, time: start.time }, clock.timeZone).instant : null;
  // A start in the gap when the clocks change moves forward, and so could pass a due time just after the gap.
  return { ...NO_DATES, dueAt, startAt: startAt && startAt > dueAt ? dueAt : startAt, timeZone: clock.timeZone };
}

/**
 * How a task with these dates begins to repeat. Its due date moves to the first one that fits the rule, and its start
 * with it. Nothing if the rule has no date from there on.
 */
export function startOfRepeat(
  rule: RepeatRule,
  dates: TaskDates,
): { startsOn: LocalDate; clockTime: LocalTime | null; dates: TaskDates } | null {
  const { dueDate, dueAt, timeZone } = dates;
  const local = dueAt && timeZone ? instantToLocal(dueAt, timeZone) : null;
  const dueOn = local?.date ?? dueDate;
  const startsOn = dueOn && firstFittingDate(rule, dueOn);
  // The rule can end before that date.
  if (!startsOn || !isOccurrence({ rule, startsOn }, startsOn)) return null;
  const clockTime = local?.time ?? null;
  return { startsOn, clockTime, dates: startsOn === dueOn ? dates : datesOn(shapeOf(dates, clockTime), startsOn) };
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
