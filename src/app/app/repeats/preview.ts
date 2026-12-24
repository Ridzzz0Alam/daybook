import type { Repeat } from "@/modules/recurrence/domain/occurrences";
import type { RepeatRule } from "@/modules/recurrence/domain/rule";
import { startAgain } from "@/modules/tasks/domain/change-repeats";
import { openOccurrencesFrom } from "@/modules/tasks/domain/later-occurrences";
import { type Occurrence, type Series, seriesOf, startOfRepeat, type StoredRepeat } from "@/modules/tasks/domain/repeats";
import { sameDates, type TaskDates } from "@/modules/tasks/domain/schedule";

export type Preview = {
  repeat: Repeat;
  /** The next three dates, or fewer if the rule ends before that. */
  dates: TaskDates[];
  /** Whether the first of them is not the date that the task has, because that does not fit the rule. */
  isMoved: boolean;
};

const DATES = 3;

/**
 * What saving this rule does to a task with these dates, by the functions that the server uses. `from` is for a task that
 * repeats already, with the occurrence from which it changes. `null` if the rule has no date from there on.
 *
 * Only the server knows all dates that were completed. A new rule that has one of these again leaves it out.
 */
export function previewOf(
  rule: RepeatRule,
  dates: TaskDates,
  from: { stored: StoredRepeat; occurrence: Occurrence } | null,
  timeZone: string,
): Preview | null {
  const series = from
    ? changed(rule, dates, from, timeZone)
    : started(rule, dates);
  if (!series) return null;
  const next = openOccurrencesFrom(series, { count: DATES, timeZone }).map((each) => each.dates);
  const [first] = next;
  return { repeat: series.repeat, dates: next, isMoved: first !== undefined && !sameDates(first, dates) };
}

function started(rule: RepeatRule, dates: TaskDates): Series | null {
  const start = startOfRepeat(rule, dates);
  if (!start) return null;
  const { startsOn, shape } = start;
  return { repeat: { rule, startsOn }, repeatsFrom: startsOn, shape, touched: [] };
}

function changed(
  rule: RepeatRule,
  dates: TaskDates,
  { stored, occurrence }: { stored: StoredRepeat; occurrence: Occurrence },
  timeZone: string,
): Series | null {
  const again = startAgain(stored, { from: occurrence, dates, rule, completed: [] }, timeZone);
  return again && seriesOf(again.repeat);
}
