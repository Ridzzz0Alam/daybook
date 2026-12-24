import { isValidDate, type LocalDate } from "@/lib/dates/local-date";
import { instantToLocal, isValidTime, localToInstant, type LocalTime } from "@/lib/dates/zoned";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";

/** What is typed in the date picker, right or wrong. */
export type DateDraft = {
  dueDate: string;
  /** `null` for an all-day date. */
  dueTime: string | null;
  /** The time counts only next to a due time. It is `null` until the user types one: `startTimeOf` says what shows then. */
  start: { date: string; time: string | null } | null;
};

export type DateField = "dueDate" | "dueTime" | "startDate" | "startTime";
export type DateErrors = Partial<Record<DateField, string>>;

const DATE_ERROR = "Enter a valid date between 1970 and 2099.";
const TIME_ERROR = "Enter a valid time as HH:MM.";
const START_ERROR = "Start must be on or before the due date.";

const MORNING = "09:00";

/** The date in a text field, or `undefined` if it is not one. */
export function dateIn(text: string): LocalDate | undefined {
  const date = text.trim();
  return isValidDate(date) ? date : undefined;
}

function timeIn(text: string): LocalTime | undefined {
  const time = text.trim();
  return isValidTime(time) ? time : undefined;
}

/** The dates of a task as text, on the clocks of `timeZone`. */
export function draftOf({ dueDate, dueAt, startDate, startAt }: TaskDates, timeZone: string): DateDraft {
  if (!dueAt) return { dueDate: dueDate ?? "", dueTime: null, start: startDate ? { date: startDate, time: null } : null };
  const due = instantToLocal(dueAt, timeZone);
  return { dueDate: due.date, dueTime: due.time, start: startAt && instantToLocal(startAt, timeZone) };
}

export const withoutTime = ({ dueDate, start }: DateDraft): DateDraft => ({
  dueDate,
  dueTime: null,
  start: start && { ...start, time: null },
});

/** What the field for the start time shows: until something is typed, the due time on the same day, or else the morning. */
export function startTimeOf({ dueDate, dueTime, start }: DateDraft): string {
  if (start?.time != null) return start.time;
  return start?.date.trim() === dueDate.trim() ? (dueTime ?? "") : MORNING;
}

/** A time that the clocks skip on that day, with the one that takes its place. */
export type SkippedTime = { entered: LocalTime; savedAs: string };

export type CheckedDraft = {
  /** `null` if something is wrong. `errors` says what. */
  dates: TaskDates | null;
  errors: DateErrors;
  /** Also there while other fields are still wrong. */
  skipped: SkippedTime[];
};

/**
 * What a draft means on the clocks of `timeZone`. A field that says the same as `saved`, the dates the task has, keeps
 * its instant: of a time that happens twice, that may be the second one.
 */
export function checkDraft(draft: DateDraft, saved: TaskDates, timeZone: string): CheckedDraft {
  const { dueTime, start } = draft;
  const errors: DateErrors = {};
  const skipped: SkippedTime[] = [];

  const readDate = (text: string, field: DateField) => {
    const date = dateIn(text);
    if (!date) errors[field] = DATE_ERROR;
    return date;
  };
  const readInstant = (date: LocalDate | undefined, text: string, field: DateField, before: Date | null) => {
    const time = timeIn(text);
    if (!time) errors[field] = TIME_ERROR;
    if (!date || !time) return null;
    if (before) {
      const same = instantToLocal(before, timeZone);
      if (same.date === date && same.time === time) return before;
    }
    const { instant, moved } = localToInstant({ date, time }, timeZone);
    if (moved) {
      const local = instantToLocal(instant, timeZone);
      // Where a whole day was skipped, the day is another one too.
      const savedAs = local.date === date ? local.time : `${local.date}, ${local.time}`;
      if (!skipped.some(({ entered }) => entered === time)) skipped.push({ entered: time, savedAs });
    }
    return instant;
  };

  const dueDate = readDate(draft.dueDate, "dueDate");
  const startDate = start ? readDate(start.date, "startDate") : undefined;
  let dates: TaskDates;
  let isLate: boolean;
  if (dueTime === null) {
    dates = { ...NO_DATES, dueDate: dueDate ?? null, startDate: startDate ?? null };
    isLate = Boolean(dueDate && startDate && startDate > dueDate);
  } else {
    const dueAt = readInstant(dueDate, dueTime, "dueTime", saved.dueAt);
    const startAt = start ? readInstant(startDate, startTimeOf(draft), "startTime", saved.startAt) : null;
    dates = { ...NO_DATES, dueAt, startAt, timeZone };
    isLate = Boolean(dueAt && startAt && startAt > dueAt);
  }
  if (isLate) errors.startDate = START_ERROR;
  return { dates: Object.keys(errors).length === 0 ? dates : null, errors, skipped };
}

const sameInstant = (a: Date | null, b: Date | null) => a?.getTime() === b?.getTime();

/** Whether two dates mean the same. The zone only says where a timed date was entered. */
export const isSameDates = (a: TaskDates, b: TaskDates): boolean =>
  a.dueDate === b.dueDate &&
  a.startDate === b.startDate &&
  sameInstant(a.dueAt, b.dueAt) &&
  sameInstant(a.startAt, b.startAt);
