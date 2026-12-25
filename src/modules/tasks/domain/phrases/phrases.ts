import { addDays, isValidDate, type LocalDate } from "@/lib/dates/local-date";
import { instantToLocal, localToInstant, todayIn, type LocalTime } from "@/lib/dates/zoned";
import type { RepeatRule } from "@/modules/recurrence/domain/rule";
import type { WeekStart } from "@/modules/settings/domain/settings";
import type { TaskDates } from "../schedule";
import { countOf, matchDay } from "./day-words";
import { beginsRepeat, matchRepeat } from "./repeat-words";
import { matchTime } from "./time-words";
import { tokenize, type Token } from "./tokens";

/** The present moment, and the zone and week start from the settings. */
export type PhraseContext = { now: Date; timeZone: string; weekStart: WeekStart };

export type TitlePhrase = {
  /** The phrase is `text.slice(start, end)` of the text as it was typed. */
  start: number;
  end: number;
  /** With `rule`, the dates of the first occurrence. */
  dates: TaskDates;
  rule: RepeatRule | null;
  /** The text without the phrase. */
  title: string;
};

/** Tokens `from` up to `to`. `dates` is `null` if they look like a date but do not clearly mean one. */
type Part = { from: number; to: number; dates: TaskDates | null; rule?: RepeatRule; isTimeOnly: boolean };

/** No phrase looks at more words than this. */
const LONGEST = 5;
const MINUTE = 60_000;

const allDay = (dueDate: LocalDate): TaskDates => ({ dueDate, dueAt: null, startDate: null, startAt: null, timeZone: null });

const timed = (dueAt: Date, timeZone: string): TaskDates => ({ dueDate: null, dueAt, startDate: null, startAt: null, timeZone });

/** Today, or tomorrow if that time is not ahead any more. */
function datesOfTime(time: LocalTime, today: LocalDate, { now, timeZone }: PhraseContext): TaskDates | null {
  for (const date of [today, addDays(today, 1)]) {
    if (!isValidDate(date)) return null;
    const { instant } = localToInstant({ date, time }, timeZone);
    if (instant > now) return timed(instant, timeZone);
  }
  return null;
}

/** So many minutes of real time after the present minute, also when the clocks change. */
function datesInMinutes(minutes: number, { now, timeZone }: PhraseContext): TaskDates | null {
  const instant = new Date((Math.floor(now.getTime() / MINUTE) + minutes) * MINUTE);
  return isValidDate(instantToLocal(instant, timeZone).date) ? timed(instant, timeZone) : null;
}

/** The repeat that starts with "every" at `everyAt`, perhaps with a time before it. */
function repeatAt(
  tokens: Token[],
  { from, everyAt, time: timeBefore }: { from: number; everyAt: number; time: LocalTime | null },
  today: LocalDate,
  { now, timeZone, weekStart }: PhraseContext,
): Part {
  const unclear: Part = { from, to: everyAt + 1, dates: null, isTimeOnly: false };
  const match = matchRepeat(tokens.slice(everyAt).map((token) => token.text), today, weekStart);
  if (!match || (timeBefore !== null && match.time !== null)) return unclear;
  const time = timeBefore ?? match.time;
  const instantOn = (date: LocalDate) => (time === null ? null : localToInstant({ date, time }, timeZone).instant);
  const start = match.startOn((date) => (instantOn(date) ?? Infinity) <= now);
  if (!start) return unclear;
  const instant = instantOn(start.date);
  const dates = instant ? timed(instant, timeZone) : allDay(start.date);
  return { from, to: everyAt + match.length, dates, rule: start.rule, isTimeOnly: false };
}

/** The part that starts at the token `from`, if one does. */
function partAt(tokens: Token[], from: number, today: LocalDate, context: PhraseContext): Part | null {
  const wordsFrom = (index: number) => tokens.slice(index, index + LONGEST).map((token) => token.text);
  const words = wordsFrom(from);

  const minutes = words[0] === "in" ? countOf(words[1], words[2], "minute") : null;
  if (minutes !== null) return { from, to: from + 3, dates: datesInMinutes(minutes, context), isTimeOnly: false };

  const timeBefore = matchTime(words);
  const dayFrom = from + (timeBefore?.length ?? 0);
  if (beginsRepeat(wordsFrom(dayFrom))) return repeatAt(tokens, { from, everyAt: dayFrom, time: timeBefore?.time ?? null }, today, context);
  const dayAt = (index: number) => matchDay(wordsFrom(index), today, context.weekStart);
  const day = dayAt(dayFrom);
  if (day === null || day.date === null) {
    if (timeBefore) return { from, to: dayFrom, dates: datesOfTime(timeBefore.time, today, context), isTimeOnly: true };
    return day && { from, to: from + day.length, dates: null, isTimeOnly: false };
  }

  const dayTo = dayFrom + day.length;
  const afterFrom = tokens[dayTo]?.text === "," ? dayTo + 1 : dayTo;
  const timeAfter = matchTime(wordsFrom(afterFrom));
  const to = timeAfter ? afterFrom + timeAfter.length : dayTo;
  if (timeAfter) {
    // "5pm tomorrow 6pm" has two times for one day, and "friday 5pm tomorrow" two days for one time.
    const nextDay = dayAt(to);
    const nextLength = nextDay?.date ? nextDay.length : 0;
    if (timeBefore || nextLength > 0) return { from, to: to + nextLength, dates: null, isTimeOnly: false };
  }

  const time = (timeBefore ?? timeAfter)?.time;
  if (time === undefined) return { from, to, dates: allDay(day.date), isTimeOnly: false };
  const { instant } = localToInstant({ date: day.date, time }, context.timeZone);
  return { from, to, dates: timed(instant, context.timeZone), isTimeOnly: false };
}

/**
 * The last phrase counts. A time next to something unclear does not: "5/3 5pm" is not today. A text with a repeat that is
 * not understood is left alone, because a date from part of it would be wrong.
 */
function lastPhrase(tokens: Token[], context: PhraseContext): (Part & { dates: TaskDates }) | null {
  const today = todayIn(context.now, context.timeZone);
  const parts: Part[] = [];
  for (let index = 0; index < tokens.length; ) {
    const part = partAt(tokens, index, today, context);
    if (part) parts.push(part);
    index = part ? part.to : index + 1;
  }

  const touch = (left: Part | undefined, right: Part | undefined) =>
    left !== undefined && right !== undefined && tokens.slice(left.to, right.from).every((token) => token.isPunctuation);
  const isRepeat = (part: Part) => part.rule !== undefined;
  if (parts.some((part) => part.dates === null && tokens.slice(part.from, part.to).some(({ text }) => text === "every"))) return null;
  // "tomorrow every day" has two first dates.
  if (parts.some((part, index) => isRepeat(part) && touch(parts[index - 1], part))) return null;
  const isUnclear = (part: Part | undefined) => part !== undefined && part.dates === null;
  for (let index = parts.length - 1; index >= 0; index--) {
    const [before, part, after] = [parts[index - 1], parts[index], parts[index + 1]];
    const isNextToUnclear = (isUnclear(before) && touch(before, part)) || (isUnclear(after) && touch(part, after));
    if (part.dates !== null && !(part.isTimeOnly && isNextToUnclear)) return { ...part, dates: part.dates };
  }
  return null;
}

/** The date phrase in the title of a new task. `null` if there is none, or if no title would be left. */
export function findPhrase(text: string, context: PhraseContext): TitlePhrase | null {
  const tokens = tokenize(text);
  const phrase = lastPhrase(tokens, context);
  if (phrase === null) return null;

  const isKept = (token: Token, index: number) => (index < phrase.from || index >= phrase.to) && !token.isPunctuation;
  if (!tokens.some(isKept)) return null;

  const start = tokens[phrase.from].start;
  const end = tokens[phrase.to - 1].end;
  const before = text.slice(0, start).trim();
  // "Tomorrow, call Bob" becomes "call Bob".
  const next = before === "" && tokens[phrase.to]?.isPunctuation ? tokens[phrase.to].end : end;
  const after = text.slice(next).trimEnd();
  const gap = before !== "" && /^\s/.test(after) ? " " : "";
  return { start, end, dates: phrase.dates, rule: phrase.rule ?? null, title: before + gap + after.trimStart() };
}

/** What a date field with this text means. `null` if the whole text is not one phrase. With `rule`, the dates are those of the first occurrence. */
export function readPhrase(text: string, context: PhraseContext): { dates: TaskDates; rule: RepeatRule | null } | null {
  const tokens = tokenize(text);
  const phrase = lastPhrase(tokens, context);
  return phrase !== null && phrase.from === 0 && phrase.to === tokens.length ? { dates: phrase.dates, rule: phrase.rule ?? null } : null;
}

/** As `readPhrase`, for a field that takes one date only. */
export function readDates(text: string, context: PhraseContext): TaskDates | null {
  const phrase = readPhrase(text, context);
  return phrase && !phrase.rule ? phrase.dates : null;
}
