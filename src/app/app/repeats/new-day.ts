import type { LocalDate } from "@/lib/dates/local-date";
import { weekdayOf } from "@/modules/recurrence/domain/periods";
import { monthDayOf, type RepeatPattern, type RepeatRule, WEEKDAYS, type Weekday, yearDayOf } from "@/modules/recurrence/domain/rule";
import { ruleFrom, startAgain } from "@/modules/tasks/domain/change-repeats";
import { openOccurrencesFrom } from "@/modules/tasks/domain/later-occurrences";
import { type Occurrence, seriesOf, shapeOf, type StoredRepeat } from "@/modules/tasks/domain/repeats";
import type { TaskDates } from "@/modules/tasks/domain/schedule";

export const weekdayIn = (date: LocalDate): Weekday => WEEKDAYS[weekdayOf(date)] ?? "MO";

/** Whether no occurrence comes after this one. */
export const isLastOne = (stored: StoredRepeat, from: Occurrence, timeZone: string): boolean =>
  openOccurrencesFrom(seriesOf(stored), { count: 1, timeZone, after: from }).length === 0;

/**
 * Whether the rule says the same as before when `from` and all later ones move to these dates. The server would also keep
 * a rule without a day of its own, such as "every year", but that is then about another day.
 */
export function fitsRule(stored: StoredRepeat, from: Occurrence, dates: TaskDates, timeZone: string): boolean {
  const day = shapeOf(dates)?.date;
  const isKept = startAgain(stored, { from, dates, rule: null, completed: [] }, timeZone) !== null;
  return isKept && day !== undefined && hasSameDay(seriesOf(stored).repeat.rule, from.originalDate, day);
}

function hasSameDay(rule: RepeatRule, before: LocalDate, day: LocalDate): boolean {
  if (rule.freq === "weekly" && !rule.weekdays) return weekdayOf(before) === weekdayOf(day);
  if (rule.freq === "monthly" && !rule.on) return before.slice(8) === day.slice(8);
  if (rule.freq === "yearly" && !rule.on) return before.slice(5) === day.slice(5);
  return true;
}

/** The rule from `from` on, with the day of its new dates in place of the old one. */
export function ruleOnNewDay(stored: StoredRepeat, from: Occurrence, dates: TaskDates, timeZone: string): RepeatRule {
  const rule = ruleFrom(stored, from, timeZone);
  const day = shapeOf(dates)?.date;
  if (!day) return rule;
  const { interval, weekStart, end } = rule;
  return { ...patternOn(rule, from.originalDate, day), interval, weekStart, end };
}

function patternOn(rule: RepeatRule, before: LocalDate, day: LocalDate): RepeatPattern {
  switch (rule.freq) {
    case "daily":
      return { freq: "daily" };
    case "weekly": {
      const others = rule.weekdays?.filter((each) => each !== weekdayIn(before)) ?? [];
      return { freq: "weekly", weekdays: WEEKDAYS.filter((each) => each === weekdayIn(day) || others.includes(each)) };
    }
    case "monthly":
      return { freq: "monthly", on: rule.on?.kind === "weekday" ? nthWeekdayOf(day) : monthDayOf(day) };
    case "yearly":
      return { freq: "yearly", on: yearDayOf(day) };
  }
}

/** Not every month has a fifth one, so that becomes the last one. */
function nthWeekdayOf(day: LocalDate) {
  const nth = Math.ceil(Number(day.slice(8)) / 7);
  return { kind: "weekday", nth: nth === 5 ? -1 : (nth as 1 | 2 | 3 | 4), weekday: weekdayIn(day) } as const;
}

/** Presses or releases a weekday of a weekly rule. `fixed`, that of its first date, stays pressed. */
export function toggleDay(rule: RepeatRule, weekday: Weekday, fixed: Weekday): RepeatRule {
  if (rule.freq !== "weekly" || weekday === fixed) return rule;
  const pressed = rule.weekdays ?? [fixed];
  const isOn = pressed.includes(weekday);
  return { ...rule, weekdays: WEEKDAYS.filter((each) => (each === weekday ? !isOn : pressed.includes(each))) };
}
