import { addDays, type LocalDate } from "@/lib/dates/local-date";
import {
  countOccurrencesBefore,
  firstFittingDate,
  firstOccurrenceFrom,
  isOccurrence,
  type Repeat,
} from "@/modules/recurrence/domain/occurrences";
import { MAX_COUNT, monthDayOf, type RepeatRule, yearDayOf } from "@/modules/recurrence/domain/rule";
import { writeRule } from "@/modules/recurrence/domain/rule-text";
import {
  currentOf,
  datesOn,
  dayOf,
  findOccurrence,
  type Occurrence,
  orderKey,
  passMissed,
  seriesOf,
  shapeOf,
  type StoredRepeat,
  type Today,
  type TouchedOccurrence,
} from "./repeats";
import { NO_DATES, sameDates, type TaskDates } from "./schedule";

/*
 * Changing one occurrence of a repeating task, or one and all later ones. Each function gives what to store. The
 * occurrence must be an open one, from `findOccurrence`.
 */

/** What to store, with the dates of the current occurrence for the task's row. */
export type ChangedRepeat = { repeat: StoredRepeat; dates: TaskDates };

/**
 * Gives one occurrence other dates. The current one is then the earliest again. If the one that was current moved behind
 * others, those before today are passed over, as when it is completed.
 */
export function moveOnly(stored: StoredRepeat, originalDate: LocalDate, dates: TaskDates, today: Today): ChangedRepeat {
  const others = stored.touched.filter((each) => each.originalDate !== originalDate);
  const touched: TouchedOccurrence[] = [...others, { ...dates, originalDate, state: "moved" }];
  const series = seriesOf({ ...stored, touched });
  const earliest = currentOf(series, today.timeZone);
  const isBehind = originalDate === stored.occurrenceDate && earliest?.originalDate !== originalDate;
  const { next, ...rest } = isBehind
    ? passMissed(series, today, originalDate)
    : { next: earliest, repeatsFrom: stored.repeatsFrom, touched };
  if (!next) throw new Error("The occurrence that was moved is open, so there is a current one");

  // Back on the dates that the rule gives it: then it needs no record, unless the rule is past it.
  const without = rest.touched.filter((each) => each.originalDate !== originalDate);
  const byRule = findOccurrence({ ...series, ...rest, touched: without }, originalDate);
  const isAsRule = typeof byRule === "object" && sameDates(byRule.dates, dates);
  const repeat = { ...stored, ...rest, touched: isAsRule ? without : rest.touched, occurrenceDate: next.originalDate };
  return { repeat, dates: next.dates };
}

/**
 * Where a change to `from` and all later ones cuts the rule: at its first date that does not come before `from`. That is
 * `from` itself, unless it was moved: which ones are later goes by the dates that the user sees. Nothing if the rule has
 * no date there.
 */
function cutOf(stored: StoredRepeat, from: Occurrence, timeZone: string): LocalDate | null {
  const { repeat, shape, repeatsFrom } = seriesOf(stored);
  // The zone of the task and that of the user can be up to two days apart.
  const nearby = addDays(dayOf(from.dates, timeZone), -2);
  let date = firstOccurrenceFrom(repeat, nearby > repeatsFrom ? nearby : repeatsFrom);
  while (date && orderKey({ originalDate: date, dates: datesOn(shape, date) }, timeZone) < orderKey(from, timeZone)) {
    date = firstOccurrenceFrom(repeat, addDays(date, 1));
  }
  return date;
}

/**
 * The touched occurrences that the change leaves alone: those from before the cut, wherever they were moved to, and those
 * that were moved to before `from`. So neither the current one nor an earlier one is ever lost.
 */
function earlierOnes(stored: StoredRepeat, from: Occurrence, timeZone: string): TouchedOccurrence[] {
  const cut = cutOf(stored, from, timeZone);
  const isBefore = (each: TouchedOccurrence) =>
    each.state === "moved" &&
    orderKey({ originalDate: each.originalDate, dates: each }, timeZone) < orderKey(from, timeZone);
  return stored.touched.filter(
    (each) => each.originalDate !== from.originalDate && (!cut || each.originalDate < cut || isBefore(each)),
  );
}

/** How many occurrences lose the dates they were moved to if `from` and all later ones change. `from` does not count. */
export function countLostMoves(stored: StoredRepeat, from: Occurrence, timeZone: string): number {
  const earlier = earlierOnes(stored, from, timeZone);
  return stored.touched.filter(
    (each) => each.state === "moved" && each.originalDate !== from.originalDate && !earlier.includes(each),
  ).length;
}

/** Ends the rule before `from`, which is not the current occurrence. So the current one stays as it is. */
export function endBefore(stored: StoredRepeat, from: Occurrence, timeZone: string): StoredRepeat {
  const { originalDate } = from;
  const { rule } = seriesOf(stored).repeat;
  const cut = cutOf(stored, from, timeZone);
  const end = cut ? ({ kind: "until", date: addDays(cut, -1) } as const) : rule.end;
  const touched = earlierOnes(stored, from, timeZone);
  // It was moved behind the last ones, so the rule still has its original date.
  if (!cut || originalDate < cut) touched.push({ ...NO_DATES, originalDate, state: "skipped" });
  return { ...stored, rule: writeRule({ ...rule, end }), touched };
}

export type LaterChange = {
  from: Occurrence;
  /** The new dates of `from`. The later ones get the same time, zone and start. */
  dates: TaskDates;
  /** Taken as it is, also its number of times. `null` keeps the rule, with the times that are left from `from` on. */
  rule: RepeatRule | null;
  /** The original dates of completed occurrences, for those that `touched` no longer has. */
  completed: LocalDate[];
};

/**
 * Starts the rule again at `from`: for the same task if `from` is its current occurrence, otherwise for a new one. What
 * is over does not come back if the rule gives its date again. Moved dates of later occurrences are lost.
 *
 * Nothing if no occurrence would be left, or if a rule that is kept does not have the new date.
 */
export function startAgain(stored: StoredRepeat, change: LaterChange, timeZone: string): ChangedRepeat | null {
  const { from, dates, completed } = change;
  const series = seriesOf(stored);
  const first = shapeOf(dates);
  if (!first) return null;
  // On a day when the clocks skip its time, the dates do not show the time that the other days have.
  const isAsBefore = sameDates(dates, datesOn(series.shape, from.originalDate));
  const { date, shape } = isAsBefore ? { date: from.originalDate, shape: series.shape } : first;

  const rule = change.rule ?? ruleFrom(stored, from, timeZone);
  const startsOn = firstFittingDate(rule, date);
  if (!startsOn || !isOccurrence({ rule, startsOn }, startsOn)) return null;
  if (!change.rule && date !== from.originalDate && !fitsAsItIs(rule, date)) return null;

  const isCurrent = from.originalDate === stored.occurrenceDate;
  const touched = new Map<LocalDate, TouchedOccurrence>();
  const add = (originalDate: LocalDate, state: "skipped" | "completed") => {
    if (originalDate >= startsOn) touched.set(originalDate, { ...NO_DATES, originalDate, state });
  };
  for (const each of completed) if (typeof findOccurrence(series, each) !== "object") add(each, "completed");
  for (const each of stored.touched) if (each.state !== "moved") add(each.originalDate, each.state);
  for (const each of earlierOnes(stored, from, timeZone)) {
    if (each.state !== "moved") continue;
    if (isCurrent) touched.set(each.originalDate, each);
    // The old task still has it, so the new one must not have it as well.
    else add(each.originalDate, "skipped");
  }

  const repeat = { rule: writeRule(rule), startsOn, ...shape, repeatsFrom: startsOn, touched: [...touched.values()] };
  const next = currentOf(seriesOf({ ...repeat, occurrenceDate: startsOn }), timeZone);
  return next && { repeat: { ...repeat, occurrenceDate: next.originalDate }, dates: next.dates };
}

/**
 * Whether a rule that is kept can start on another date. One without a day takes that of its start, and would then leave
 * out the months without a 31st, or most years for 29 February, where a new rule uses the last day.
 */
function fitsAsItIs(rule: RepeatRule, date: LocalDate): boolean {
  if (rule.freq === "monthly" && !rule.on) return monthDayOf(date).kind === "day";
  if (rule.freq === "yearly" && !rule.on) return yearDayOf(date) === null;
  return firstFittingDate(rule, date) === date;
}

/** The rule as it is from one open occurrence on: an end after a number of times has those that are left. */
export const ruleFrom = (stored: StoredRepeat, from: Occurrence, timeZone: string): RepeatRule =>
  timesLeft(seriesOf(stored).repeat, from, cutOf(stored, from, timeZone));

/** `from` counts, and all that the rule has from the cut on. */
function timesLeft(repeat: Repeat, { originalDate }: Occurrence, cut: LocalDate | null): RepeatRule {
  const { rule } = repeat;
  if (rule.end.kind !== "count") return rule;
  const later = cut ? rule.end.count - countOccurrencesBefore(repeat, cut) : 0;
  const count = cut && originalDate >= cut ? later : later + 1;
  return { ...rule, end: { kind: "count", count: Math.min(count, MAX_COUNT) } };
}
