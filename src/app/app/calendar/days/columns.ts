import { addDays, daysBetween, type LocalDate } from "@/lib/dates/local-date";
import type { DayRange } from "@/modules/tasks/domain/calendar";
import type { StoredTask } from "../../tasks/store/task-state";
import { type DayHours, firstMinute, type Hour, isIn, startHour } from "./day-hours";

/* The hours of several days side by side. Each day has its own (`day-hours.ts`); this is what they share. */

export const daysIn = ({ from, to }: DayRange): LocalDate[] =>
  Array.from({ length: daysBetween(from, to) + 1 }, (_, index) => addDays(from, index));

/** The chosen `day` of a week or, while another week is still `shown`, the day in the same place there. */
export function dayWhileLoading(day: LocalDate, asked: DayRange, shown: DayRange): LocalDate {
  const same = addDays(shown.from, daysBetween(asked.from, day));
  return same < shown.to ? same : shown.to;
}

const isOrdinary = ({ hours }: DayHours): boolean =>
  hours.length === 24 && hours.every(({ time }, index) => time === `${String(index).padStart(2, "0")}:00`);

/** The day whose hours are at the side, for all days: one on which the clocks do not change. */
const sideDay = (days: DayHours[]): DayHours | undefined => days.find(isOrdinary) ?? days[0];

export const sideHours = (days: DayHours[]): Hour[] => sideDay(days)?.hours ?? [];

/** Whether a day needs its own hours in its column, because those at the side are not right for all of it. */
export const hasOwnHours = ({ hours }: DayHours, side: Hour[]): boolean =>
  hours.some(({ time }, index) => time !== side[index]?.time);

/** The minute at the top when the hours open. `timed` has the tasks in the hours of each day. */
export function firstMinuteOf(days: DayHours[], timed: StoredTask[][], now: Date): number {
  const day = days.find((day) => isIn(day, now)) ?? sideDay(days);
  if (!day) return 0;
  const opening = firstMinute(day, now, []);
  if (isIn(day, now)) return opening;
  // 08:00 has another place on a day on which the clocks change, so only days with an earlier task count.
  const earlier = days
    .map((other, column) => ({ first: firstMinute(other, now, timed[column] ?? []), morning: firstMinute(other, now, []) }))
    .filter(({ first, morning }) => first < morning);
  return Math.min(opening, ...earlier.map(({ first }) => first));
}

/** An hour in one of the days, by their numbers. */
export type HourPlace = { column: number; index: number };

/** The hour that Tab comes to first: the one that it is now, or 08:00 on the first day. */
export function openingHour(days: DayHours[], now: Date): HourPlace {
  const column = Math.max(0, days.findIndex((day) => isIn(day, now)));
  const day = days[column];
  return { column, index: day ? startHour(day, now) : 0 };
}

/**
 * Where a key moves the focus in the hours, or `undefined` for a key that does not. Another day keeps the time on the
 * clock. If the clocks skip it there, it is the next one, and of two the first.
 */
export function hourForKey(key: string, { column, index }: HourPlace, days: DayHours[]): HourPlace | undefined {
  const hours = days[column]?.hours ?? [];
  const last = Math.max(0, hours.length - 1);
  const beside = (to: number): HourPlace => {
    const others = days[to]?.hours;
    const time = hours[index]?.time;
    if (!others?.length || time === undefined) return { column, index };
    const same = others.findIndex((hour) => hour.time >= time);
    return { column: to, index: same === -1 ? others.length - 1 : same };
  };
  switch (key) {
    case "ArrowUp":
      return { column, index: Math.max(index - 1, 0) };
    case "ArrowDown":
      return { column, index: Math.min(index + 1, last) };
    case "Home":
      return { column, index: 0 };
    case "End":
      return { column, index: last };
    case "ArrowLeft":
      return beside(column - 1);
    case "ArrowRight":
      return beside(column + 1);
    default:
      return undefined;
  }
}
