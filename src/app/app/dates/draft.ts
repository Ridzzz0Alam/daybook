import { isValidDate, type LocalDate } from "@/lib/dates/local-date";
import { instantToLocal, isValidTime, localToInstant, type LocalTime } from "@/lib/dates/zoned";
import { type PhraseContext, readPhrase } from "@/modules/tasks/domain/phrases/phrases";
import type { RepeatRule } from "@/modules/recurrence/domain/rule";
import { NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";

/** What is typed in the date picker, right or wrong. */
export type DateDraft = {
  dueDate: string;
  /** The day that `dueDate` meant when it was typed, if that is a phrase such as "tomorrow". */
  phraseDay?: LocalDate;
  /** What a phrase such as "every monday" repeats by. */
  rule?: RepeatRule;
  /** Whether there is such a phrase, for a task that cannot take its rule. */
  isRuleRefused?: boolean;
  /** The due time that a phrase filled in, its moment, and the due time from before. */
  filled?: { time: LocalTime; at: Date; before: string | null };
  /** `null` for an all-day date. */
  dueTime: string | null;
  /** The time counts only next to a due time. It is `null` until the user types one: `startTimeOf` says what shows then. */
  start: { date: string; time: string | null } | null;
};

export type DateField = "dueDate" | "dueTime" | "startDate" | "startTime";
export type DateErrors = Partial<Record<DateField, string>>;

const DATE_ERROR = "Enter a valid date between 1970 and 2099.";
/** For a task that repeats already, and a completed one. */
export const RULE_REFUSED = {
  repeating: "To change the repeat, use “Repeat”.",
  completed: "A completed task cannot repeat.",
};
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

/** The day that the field for the due date means, or `undefined` if it is not one. */
export const dueDayOf = ({ dueDate, phraseDay }: DateDraft): LocalDate | undefined => phraseDay ?? dateIn(dueDate);

/** The draft with a day that was chosen, not typed. The due time stays, wherever it came from. */
export const pickDueDay = (draft: DateDraft, day: LocalDate): DateDraft => ({
  ...draft,
  dueDate: day,
  phraseDay: undefined,
  rule: undefined,
  isRuleRefused: undefined,
  filled: undefined,
});

/**
 * The draft with another text in the field for the due date. A time in it goes to the field for the time, and goes away
 * again with the words, unless the user changed it there. A text that means no date, which is often half a phrase, leaves
 * the time as it is. So does one with a repeat, unless the task `canRepeat` by it.
 */
export function typeDueDate(draft: DateDraft, text: string, context: PhraseContext, canRepeat = false): DateDraft {
  const cleared = { ...draft, dueDate: text, phraseDay: undefined, rule: undefined, isRuleRefused: undefined };
  const plain = dateIn(text);
  const phrase = plain ? null : readPhrase(text, context);
  const read = plain ? { ...NO_DATES, dueDate: plain } : phrase?.dates;
  if (!read) return cleared;
  if (phrase?.rule && !canRepeat) return { ...cleared, isRuleRefused: true };
  const next = { ...cleared, rule: phrase?.rule ?? undefined };

  const { dueTime, filled } = draft;
  const before = filled && filled.time === dueTime ? filled.before : dueTime;
  if (read.dueAt) {
    const { date, time } = instantToLocal(read.dueAt, context.timeZone);
    return { ...next, phraseDay: date, dueTime: time, filled: { time, at: read.dueAt, before } };
  }
  const allDay = { ...next, phraseDay: plain ? undefined : (read.dueDate ?? undefined), filled: undefined };
  return before === null ? withoutTime(allDay) : { ...allDay, dueTime: before };
}

export const withoutTime = ({ start, ...draft }: DateDraft): DateDraft => ({
  ...draft,
  dueTime: null,
  filled: undefined,
  start: start && { ...start, time: null },
});

/** What the field for the start time shows: until something is typed, the due time on the same day, or else the morning. */
export function startTimeOf(draft: DateDraft): string {
  const { dueDate, dueTime, start } = draft;
  if (start?.time != null) return start.time;
  return start?.date.trim() === (dueDayOf(draft) ?? dueDate.trim()) ? (dueTime ?? "") : MORNING;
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
 * its instant: of a time that happens twice, that may be the second one. So does a time from a phrase.
 */
export function checkDraft(draft: DateDraft, saved: TaskDates, timeZone: string): CheckedDraft {
  const { dueTime, start } = draft;
  const errors: DateErrors = {};
  const skipped: SkippedTime[] = [];

  const checkDate = (date: LocalDate | undefined, field: DateField) => {
    if (!date) errors[field] = DATE_ERROR;
    return date;
  };
  const readInstant = (
    date: LocalDate | undefined,
    text: string,
    field: DateField,
    known: (Date | null | undefined)[],
  ) => {
    const time = timeIn(text);
    if (!time) errors[field] = TIME_ERROR;
    if (!date || !time) return null;
    for (const instant of known) {
      const same = instant && instantToLocal(instant, timeZone);
      if (same && same.date === date && same.time === time) return instant;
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

  const dueDate = checkDate(dueDayOf(draft), "dueDate");
  const startDate = start ? checkDate(dateIn(start.date), "startDate") : undefined;
  let dates: TaskDates;
  let isLate: boolean;
  if (dueTime === null) {
    dates = { ...NO_DATES, dueDate: dueDate ?? null, startDate: startDate ?? null };
    isLate = Boolean(dueDate && startDate && startDate > dueDate);
  } else {
    const dueAt = readInstant(dueDate, dueTime, "dueTime", [draft.filled?.at, saved.dueAt]);
    const startAt = start ? readInstant(startDate, startTimeOf(draft), "startTime", [saved.startAt]) : null;
    dates = { ...NO_DATES, dueAt, startAt, timeZone };
    isLate = Boolean(dueAt && startAt && startAt > dueAt);
  }
  if (isLate) errors.startDate = START_ERROR;
  return { dates: Object.keys(errors).length === 0 ? dates : null, errors, skipped };
}

/** What the phrase in the field for the due date means, together with the time below it. `null` without a phrase. */
export function phraseDates(draft: DateDraft, saved: TaskDates, timeZone: string): TaskDates | null {
  if (!draft.phraseDay) return null;
  return checkDraft({ ...draft, start: null }, saved, timeZone).dates ?? { ...NO_DATES, dueDate: draft.phraseDay };
}

const sameInstant = (a: Date | null, b: Date | null) => a?.getTime() === b?.getTime();

/** Whether two dates mean the same. The zone only says where a timed date was entered. */
export const isSameDates = (a: TaskDates, b: TaskDates): boolean =>
  a.dueDate === b.dueDate &&
  a.startDate === b.startDate &&
  sameInstant(a.dueAt, b.dueAt) &&
  sameInstant(a.startAt, b.startAt);
