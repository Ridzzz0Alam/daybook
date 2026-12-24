import { addDays, type LocalDate } from "@/lib/dates/local-date";
import { firstOccurrenceFrom, occurrencesInRange } from "@/modules/recurrence/domain/occurrences";
import { type DayRange, isOnDays } from "./calendar";
import { datesOn, dayOf, findOccurrence, type Occurrence, orderKey, type Series, seriesOf, type StoredRepeat } from "./repeats";

/*
 * The open occurrences of a repeating task besides the current one, worked out from the rule (ADR 0014). The service and
 * the browser both use this.
 */

/** The zone of the task and that of the user can be up to two days apart. */
const ZONE_DAYS = 2;

const inOrder = (occurrences: Occurrence[], timeZone: string): Occurrence[] =>
  occurrences
    .map((occurrence) => ({ occurrence, key: orderKey(occurrence, timeZone) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ occurrence }) => occurrence);

/** Moved ones are open as long as they are in `touched`. */
const movedOnes = (series: Series): Occurrence[] =>
  series.touched.flatMap(({ originalDate }) => {
    const found = findOccurrence(series, originalDate);
    return typeof found === "object" ? [found] : [];
  });

/**
 * The dates between which the rule can have an occurrence that is on these days. One that is due after the last of them can
 * start on it.
 */
const ruleRange = ({ repeatsFrom, shape }: Series, { from, to }: DayRange): DayRange => {
  const first = addDays(from, -ZONE_DAYS);
  return { from: first > repeatsFrom ? first : repeatsFrom, to: addDays(to, ZONE_DAYS + (shape.startDaysBefore ?? 0)) };
};

/**
 * Whether there may be later occurrences on any of these days. Quick, because it stops at the first one. It can say yes for
 * one that is a day or two beside them.
 */
export function mayHaveLater(stored: StoredRepeat, range: DayRange): boolean {
  const series = seriesOf(stored);
  if (series.touched.some(({ state }) => state === "moved")) return true;
  const { from, to } = ruleRange(series, range);
  const isOver = new Set([stored.occurrenceDate, ...series.touched.map(({ originalDate }) => originalDate)]);
  let date = firstOccurrenceFrom(series.repeat, from);
  while (date && isOver.has(date)) date = firstOccurrenceFrom(series.repeat, addDays(date, 1));
  return date !== null && date <= to;
}

/**
 * The open occurrences that are on any of these days in the zone of the user, in order, without the current one. With
 * `today`, those that were due before it are left out: they are passed over when the current one is completed.
 */
export function laterOccurrences(
  stored: StoredRepeat,
  { from, to }: DayRange,
  timeZone: string,
  today?: LocalDate,
): Occurrence[] {
  const series = seriesOf(stored);
  const { repeat, shape, touched } = series;
  const isTouched = new Set(touched.map((each) => each.originalDate));
  const byRuleIn = ruleRange(series, { from: today && today > from ? today : from, to });
  const byRule = occurrencesInRange(repeat, byRuleIn.from, byRuleIn.to)
    .filter((date) => !isTouched.has(date))
    .map((originalDate) => ({ originalDate, dates: datesOn(shape, originalDate) }));
  const later = [...byRule, ...movedOnes(series)].filter(
    ({ originalDate, dates }) =>
      originalDate !== stored.occurrenceDate &&
      isOnDays(dates, { from, to }, timeZone) &&
      (!today || dayOf(dates, timeZone) >= today),
  );
  return inOrder(later, timeZone);
}

/**
 * The first `count` open occurrences in the order of their dates. With `after`, only those that come after it, and with
 * `today` none that was due before it.
 */
export function openOccurrencesFrom(
  series: Series,
  { count, timeZone, after, today }: { count: number; timeZone: string; after?: Occurrence; today?: LocalDate },
): Occurrence[] {
  const { repeat, repeatsFrom, shape, touched } = series;
  const isWanted = (each: Occurrence) =>
    (!after || orderKey(each, timeZone) > orderKey(after, timeZone)) && (!today || dayOf(each.dates, timeZone) >= today);
  const starts = [repeatsFrom];
  if (after) starts.push(addDays(dayOf(after.dates, timeZone), -ZONE_DAYS));
  if (today) starts.push(addDays(today, -ZONE_DAYS));

  const found = movedOnes(series).filter(isWanted);
  let untouched = 0;
  let date = firstOccurrenceFrom(repeat, starts.reduce((a, b) => (a > b ? a : b)));
  while (date && untouched < count) {
    const originalDate = date;
    const occurrence = { originalDate, dates: datesOn(shape, originalDate) };
    if (!touched.some((each) => each.originalDate === originalDate) && isWanted(occurrence)) {
      found.push(occurrence);
      untouched += 1;
    }
    date = firstOccurrenceFrom(repeat, addDays(originalDate, 1));
  }
  return inOrder(found, timeZone).slice(0, count);
}

/** The open occurrence just before `from`, also if it is the current one. */
export function lastOccurrenceBefore(stored: StoredRepeat, from: Occurrence, timeZone: string): Occurrence | null {
  const current = findOccurrence(seriesOf(stored), stored.occurrenceDate);
  if (typeof current !== "object") return null;
  const range = { from: dayOf(current.dates, timeZone), to: dayOf(from.dates, timeZone) };
  const isBefore = (each: Occurrence) => orderKey(each, timeZone) < orderKey(from, timeZone);
  return [current, ...laterOccurrences(stored, range, timeZone)].filter(isBefore).at(-1) ?? null;
}
