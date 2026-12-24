import { isValidTime, type LocalTime } from "@/lib/dates/zoned";

export type TimeMatch = { length: number; time: LocalTime };

/** How "am" and "pm" are written. With full stops they are not understood, but still say that "5:30 p.m." is not 05:30. */
export const isHalf = (word: string | undefined) => word !== undefined && /^[ap]\.?m$/.test(word);

/** "17:00", or with `half` "5" and "5:30". */
function timeOf(clock: string, half: string | undefined): LocalTime | null {
  const [, hours, minutes] = /^(\d{1,2})(?::(\d{2}))?$/.exec(clock) ?? [];
  if (hours === undefined) return null;
  let hour = Number(hours);
  if (half === undefined) {
    if (minutes === undefined) return null;
  } else {
    // "12am" is midnight, which can be the start or the end of a day, and "12:30am" has the same problem.
    if (hour < 1 || hour > 12 || (hour === 12 && half === "am")) return null;
    if (half === "pm") hour = (hour % 12) + 12;
  }
  const time = `${String(hour).padStart(2, "0")}:${minutes ?? "00"}`;
  return isValidTime(time) ? time : null;
}

/** The words for a clock time that `words` begins with: "17:00", "5pm", "5:30 pm" or "noon", perhaps after "at". */
export function matchTime(words: string[]): TimeMatch | null {
  const first = words[0] === "at" ? 1 : 0;
  const word = words[first];
  if (word === undefined) return null;
  const [, clock, joined] = /^([\d:]+)(am|pm)$/.exec(word) ?? [undefined, word, undefined];
  const next = words[first + 1];
  const separate = joined === undefined && (next === "am" || next === "pm") ? next : undefined;
  const length = first + (separate === undefined ? 1 : 2);
  if (isHalf(words[length])) return null;
  const time = word === "noon" && separate === undefined ? "12:00" : timeOf(clock, joined ?? separate);
  return time === null ? null : { length, time };
}
