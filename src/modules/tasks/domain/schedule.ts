import { z } from "zod";
import { isValidDate, type LocalDate } from "@/lib/dates/local-date";
import { instantToLocal } from "@/lib/dates/zoned";
import { isValidTimeZone } from "@/modules/settings/domain/settings";

/**
 * When a task is due and starts (ADR 0013). All-day: `dueDate`, and perhaps `startDate`. Timed: `dueAt` with `timeZone`,
 * the IANA zone it was entered in, and perhaps `startAt`. Without a due date, all of them are `null`.
 */
export type TaskDates = {
  dueDate: LocalDate | null;
  dueAt: Date | null;
  startDate: LocalDate | null;
  startAt: Date | null;
  timeZone: string | null;
};

export const NO_DATES: TaskDates = { dueDate: null, dueAt: null, startDate: null, startAt: null, timeZone: null };

/** Only the dates of a task. */
export const datesIn = ({ dueDate, dueAt, startDate, startAt, timeZone }: TaskDates): TaskDates => ({
  dueDate,
  dueAt,
  startDate,
  startAt,
  timeZone,
});

export const hasDates = ({ dueDate, dueAt }: TaskDates): boolean => dueDate !== null || dueAt !== null;

const DATE_FIELDS = Object.keys(NO_DATES) as (keyof TaskDates)[];

export const sameDates = (a: TaskDates, b: TaskDates): boolean =>
  DATE_FIELDS.every((field) => a[field]?.valueOf() === b[field]?.valueOf());

const MINUTE = 60_000;

/** A whole minute, in the years 1970 to 2099 on the clocks of `timeZone`. */
function isValidInstant(instant: Date, timeZone: string): boolean {
  const year = instant.getUTCFullYear();
  // Far outside those years, `Temporal` throws.
  if (!(year >= 1969 && year <= 2100) || instant.getTime() % MINUTE !== 0) return false;
  return isValidDate(instantToLocal(instant, timeZone).date);
}

/** The fields that are impossible, by themselves or next to the others. None for dates that a task can have. */
export function wrongDateFields(dates: TaskDates): (keyof TaskDates)[] {
  const { dueDate, dueAt, startDate, startAt, timeZone } = dates;
  const zone = timeZone !== null && isValidTimeZone(timeZone) ? timeZone : null;
  const isWrongInstant = (instant: Date | null) => instant !== null && zone !== null && !isValidInstant(instant, zone);
  const isWrong: Record<keyof TaskDates, boolean> = {
    dueDate: dueDate !== null && !isValidDate(dueDate),
    dueAt: isWrongInstant(dueAt) || (dueAt !== null && dueDate !== null),
    startDate: startDate !== null && (!isValidDate(startDate) || dueDate === null || startDate > dueDate),
    startAt: isWrongInstant(startAt) || (startAt !== null && (dueAt === null || startAt > dueAt)),
    timeZone: dueAt === null ? timeZone !== null : zone === null,
  };
  return DATE_FIELDS.filter((field) => isWrong[field]);
}

/** A `Date` from code on the server, or its JSON form. */
export const instantSchema = z.union([z.date(), z.iso.datetime().transform((text) => new Date(text))]);

/** For an object with dates in it, together with `refuseWrongDates`. What is left out is `null`. */
export const dateFields = {
  dueDate: z.string().nullable().default(null),
  dueAt: instantSchema.nullable().default(null),
  startDate: z.string().nullable().default(null),
  startAt: instantSchema.nullable().default(null),
  timeZone: z.string().nullable().default(null),
};

export function refuseWrongDates(dates: TaskDates, context: z.RefinementCtx): void {
  for (const field of wrongDateFields(dates)) {
    context.addIssue({ code: "custom", path: [field], message: "Impossible date" });
  }
}

export const datesSchema = z.object(dateFields).superRefine(refuseWrongDates);
