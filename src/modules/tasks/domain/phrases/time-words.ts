import { isValidTime, type LocalTime } from "@/lib/dates/zoned";

export type TimeMatch = { length: number; time: LocalTime };

function timeOf(word: string): LocalTime | null {
  if (word === "noon") return "12:00";
  if (/^\d{1,2}:\d{2}$/.test(word)) {
    const time = word.padStart(5, "0");
    return isValidTime(time) ? time : null;
  }
  const [, digits, half] = /^(\d{1,2})(am|pm)$/.exec(word) ?? [];
  const hour = Number(digits);
  // "12am" is midnight, which can be the start or the end of a day.
  if (digits === undefined || hour < 1 || hour > 12 || (hour === 12 && half === "am")) return null;
  return `${String(half === "pm" ? (hour % 12) + 12 : hour).padStart(2, "0")}:00`;
}

/** The words for a clock time that `words` begins with: "17:00", "5pm" or "noon", perhaps after "at". */
export function matchTime(words: string[]): TimeMatch | null {
  const length = words[0] === "at" ? 2 : 1;
  const word = words[length - 1];
  const time = word === undefined ? null : timeOf(word);
  // "5:30 pm" is not 05:30.
  if (time === null || words[length] === "am" || words[length] === "pm") return null;
  return { length, time };
}
