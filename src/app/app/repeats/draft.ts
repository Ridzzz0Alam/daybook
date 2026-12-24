import { addMonths, isValidDate, type LocalDate } from "@/lib/dates/local-date";
import { firstFittingDate } from "@/modules/recurrence/domain/occurrences";
import { weekdayOf } from "@/modules/recurrence/domain/periods";
import {
  MAX_COUNT,
  MAX_INTERVAL,
  type MonthDay,
  monthDayOf,
  type RepeatEnd,
  type RepeatPattern,
  type RepeatRule,
  WEEKDAYS,
  type Weekday,
  yearDayOf,
} from "@/modules/recurrence/domain/rule";
import { writeRule } from "@/modules/recurrence/domain/rule-text";
import { describeRule } from "@/modules/recurrence/domain/rule-words";

/** `stored` is the rule that the task has, if the fields cannot show it. */
export type Choice = "stored" | "daily" | "workdays" | "weekly" | "monthly" | "yearly" | "custom";
export type Unit = RepeatRule["freq"];
export type Nth = Extract<MonthDay, { kind: "weekday" }>["nth"];

/** What is in the fields of the Repeat dialog, right or wrong. */
export type RepeatDraft = {
  choice: Choice;
  /** The fields for "Custom". */
  interval: string;
  unit: Unit;
  weekdays: Weekday[];
  month: "day" | "weekday" | "lastDay" | "lastWorkingDay";
  day: string;
  nth: Nth;
  weekday: Weekday;
  end: RepeatEnd["kind"];
  until: string;
  count: string;
};

/** Top to bottom, as in the dialog. */
export const FIELDS = ["interval", "day", "until", "count"] as const;
export type RepeatField = (typeof FIELDS)[number];
export type RepeatErrors = Partial<Record<RepeatField, string>>;

const NUMBER_ERROR = "Enter a number from 1 to 999.";
const DAY_ERROR = "Enter a day from 1 to 31.";
const DATE_ERROR = "Enter a valid date between 1970 and 2099.";
const END_ERROR = "The end must be on or after the first date.";

const FROM_MONDAY: Weekday[] = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];
const WORKING_DAYS = FROM_MONDAY.slice(0, 5);
const READY_MADE = ["daily", "workdays", "weekly", "monthly", "yearly"] as const;

const weekdayIn = (date: LocalDate): Weekday => WEEKDAYS[weekdayOf(date)] ?? "MO";

/** The fields for a task that is due on `date` and does not repeat yet. */
export function newDraft(date: LocalDate): RepeatDraft {
  const day = Number(date.slice(8));
  const nth = Math.ceil(day / 7);
  return {
    choice: "weekly",
    interval: "1",
    unit: "weekly",
    weekdays: [weekdayIn(date)],
    month: "day",
    day: String(day),
    // Not every month has a fifth one.
    nth: nth === 5 ? -1 : (nth as Nth),
    weekday: weekdayIn(date),
    end: "never",
    until: addMonths(date, 3),
    count: "10",
  };
}

const plain = (pattern: RepeatPattern): RepeatRule => ({ ...pattern, interval: 1, weekStart: 1, end: { kind: "never" } });

function patternFor(choice: (typeof READY_MADE)[number], date: LocalDate): RepeatPattern {
  switch (choice) {
    case "daily":
      return { freq: "daily" };
    case "workdays":
      return { freq: "weekly", weekdays: WORKING_DAYS };
    case "weekly":
      return { freq: "weekly", weekdays: [weekdayIn(date)] };
    case "monthly":
      return { freq: "monthly", on: monthDayOf(date) };
    case "yearly":
      return { freq: "yearly", on: yearDayOf(date) };
  }
}

/** The choices of "Repeats" for a task that is due on `date`. `stored` is its rule, if it has one. */
export function choicesFor(date: LocalDate, stored: RepeatRule | null): { value: Choice; label: string }[] {
  const readyMade = READY_MADE.map((value) => ({
    value,
    label: value === "workdays" ? "Monday to Friday" : describeRule({ rule: plain(patternFor(value, date)), startsOn: date }),
  }));
  const own =
    stored && draftOf(stored, date).choice === "stored"
      ? [{ value: "stored" as const, label: describeRule({ rule: { ...stored, end: { kind: "never" } }, startsOn: date }) }]
      : [];
  return [...own, ...readyMade, { value: "custom", label: "Custom" }];
}

/** Without the end, and with the day that a rule without one takes from its date. */
function patternText(rule: RepeatRule, date: LocalDate): string {
  const weekdays = rule.freq === "weekly" && !rule.weekdays ? { weekdays: [weekdayIn(date)] } : {};
  return writeRule({ ...rule, ...weekdays, weekStart: 1, end: { kind: "never" } } as RepeatRule);
}

/** The fields for a stored rule. `date` is that of the occurrence from which it would change. */
export function draftOf(rule: RepeatRule, date: LocalDate): RepeatDraft {
  const { interval, end } = rule;
  const draft: RepeatDraft = {
    ...newDraft(date),
    ...fieldsOf(rule),
    interval: String(interval),
    unit: rule.freq,
    end: end.kind,
    ...(end.kind === "until" && { until: end.date }),
    ...(end.kind === "count" && { count: String(end.count) }),
  };
  const stored = patternText(rule, date);
  const isShown = (choice: Choice) => {
    const pattern = ruleIn({ ...draft, choice }, date);
    return pattern !== null && patternText(pattern, date) === stored;
  };
  return { ...draft, choice: [...READY_MADE, "custom" as const].find(isShown) ?? "stored" };
}

function fieldsOf(rule: RepeatRule): Partial<RepeatDraft> {
  if (rule.freq === "weekly") return rule.weekdays ? { weekdays: [...rule.weekdays] } : {};
  if (rule.freq !== "monthly" || !rule.on) return {};
  const { on } = rule;
  if (on.kind === "weekday") return { month: "weekday", nth: on.nth, weekday: on.weekday };
  if (on.kind === "lastWorkingDay") return { month: "lastWorkingDay" };
  if (on.day === 31) return { month: "lastDay" };
  return { month: "day", day: String(on.day) };
}

/** Presses or releases a weekday. The last one that is pressed stays. */
export function toggleWeekday(draft: RepeatDraft, weekday: Weekday): RepeatDraft {
  const { weekdays } = draft;
  const isOn = weekdays.includes(weekday);
  if (isOn && weekdays.length === 1) return draft;
  const next = isOn ? weekdays.filter((each) => each !== weekday) : [...weekdays, weekday];
  return { ...draft, weekdays: FROM_MONDAY.filter((each) => next.includes(each)) };
}

function numberIn(text: string, max: number): number | null {
  const number = /^\s*\d{1,4}\s*$/.test(text) ? Number(text) : 0;
  return number >= 1 && number <= max ? number : null;
}

function monthDayIn({ month, day, nth, weekday }: RepeatDraft): MonthDay | null {
  if (month === "weekday") return { kind: "weekday", nth, weekday };
  if (month === "lastWorkingDay") return { kind: "lastWorkingDay" };
  if (month === "lastDay") return { kind: "dayOrLast", day: 31 };
  const number = numberIn(day, 31);
  // Any month that has this day.
  return number === null ? null : monthDayOf(`2027-01-${String(number).padStart(2, "0")}`);
}

/** What repeats, without the end. `null` if a number is wrong. */
function ruleIn(draft: RepeatDraft, date: LocalDate): RepeatRule | null {
  const { choice, unit } = draft;
  if (choice === "stored") return null;
  if (choice !== "custom") return plain(patternFor(choice, date));
  const interval = numberIn(draft.interval, MAX_INTERVAL);
  if (!interval) return null;
  if (unit === "weekly") {
    const weekdays = FROM_MONDAY.filter((each) => draft.weekdays.includes(each));
    return { ...plain({ freq: "weekly", weekdays }), interval };
  }
  if (unit !== "monthly") return { ...plain(patternFor(unit, date)), interval };
  const on = monthDayIn(draft);
  return on && { ...plain({ freq: "monthly", on }), interval };
}

/**
 * What the fields mean for a task that is due on `date`. `rule` is `null` if something is wrong, and `errors` says what.
 * `stored` is the rule of the task, for the choice of that name. While the fields still say the same as that rule, its
 * weeks begin as before: another first day of the week in the settings must not move any date.
 */
export function checkDraft(
  draft: RepeatDraft,
  { date, weekStart, stored }: { date: LocalDate; weekStart: RepeatRule["weekStart"]; stored: RepeatRule | null },
): { rule: RepeatRule | null; errors: RepeatErrors } {
  const errors: RepeatErrors = {};
  if (draft.choice === "custom") {
    if (!numberIn(draft.interval, MAX_INTERVAL)) errors.interval = NUMBER_ERROR;
    if (draft.unit === "monthly" && !monthDayIn(draft)) errors.day = DAY_ERROR;
  }
  const pattern = draft.choice === "stored" ? stored : ruleIn(draft, date);
  let end: RepeatEnd = { kind: "never" };
  if (draft.end === "count") {
    const count = numberIn(draft.count, MAX_COUNT);
    if (count) end = { kind: "count", count };
    else errors.count = NUMBER_ERROR;
  }
  if (draft.end === "until") {
    const until = draft.until.trim();
    const first = pattern && firstFittingDate(pattern, date);
    if (!isValidDate(until)) errors.until = DATE_ERROR;
    else if (first && until < first) errors.until = END_ERROR;
    end = { kind: "until", date: until };
  }
  if (!pattern || Object.keys(errors).length > 0) return { rule: null, errors };
  const isAsBefore = stored !== null && patternText(pattern, date) === patternText(stored, date);
  return { rule: { ...pattern, weekStart: isAsBefore ? stored.weekStart : weekStart, end }, errors };
}
