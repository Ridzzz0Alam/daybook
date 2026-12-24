import { Temporal } from "temporal-polyfill";
import type { LocalDate } from "./local-date";

/** A clock time to the minute as "HH:MM", 00:00 to 23:59. */
export type LocalTime = string;

export type LocalDateTime = { date: LocalDate; time: LocalTime };

/** `end` is not part of the range: it is the start of the day after the last one. */
export type InstantRange = { start: Date; end: Date };

function toDate(value: Temporal.ZonedDateTime): Date {
  return new Date(value.epochMilliseconds);
}

function inZone(instant: Date, timeZone: string): Temporal.ZonedDateTime {
  return Temporal.Instant.fromEpochMilliseconds(instant.getTime()).toZonedDateTimeISO(timeZone);
}

/** Strict "HH:MM". For input from outside. */
export function isValidTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * The instant at which the clocks in `timeZone` show this date and time. A time that the clocks skip moves forward by
 * the length of the gap, and `moved` is true. A time that happens twice is the first of the two.
 */
export function localToInstant({ date, time }: LocalDateTime, timeZone: string): { instant: Date; moved: boolean } {
  const local = Temporal.PlainDate.from(date).toPlainDateTime(time);
  const zoned = local.toZonedDateTime(timeZone, { disambiguation: "compatible" });
  return { instant: toDate(zoned), moved: !zoned.toPlainDateTime().equals(local) };
}

/** What the clocks in `timeZone` show at this instant. Seconds are left out, not rounded. */
export function instantToLocal(instant: Date, timeZone: string): LocalDateTime {
  const zoned = inZone(instant, timeZone);
  return {
    date: zoned.toPlainDate().toString(),
    time: zoned.toPlainTime().toString({ smallestUnit: "minute", roundingMode: "trunc" }),
  };
}

export function todayIn(now: Date, timeZone: string): LocalDate {
  return inZone(now, timeZone).toPlainDate().toString();
}

/** The first moment of a day, which is not 00:00 where the clocks skip midnight. */
export function startOfDay(date: LocalDate, timeZone: string): Date {
  return toDate(Temporal.PlainDate.from(date).toZonedDateTime(timeZone));
}

/** The instants from the start of `firstDay` to the end of `lastDay`. For one day, pass it twice. */
export function rangeOfDays(firstDay: LocalDate, lastDay: LocalDate, timeZone: string): InstantRange {
  const dayAfter = Temporal.PlainDate.from(lastDay).add({ days: 1 });
  return { start: startOfDay(firstDay, timeZone), end: toDate(dayAfter.toZonedDateTime(timeZone)) };
}

/** The instant at which `todayIn` changes next. */
export function nextMidnight(now: Date, timeZone: string): Date {
  return toDate(inZone(now, timeZone).toPlainDate().add({ days: 1 }).toZonedDateTime(timeZone));
}
