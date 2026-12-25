import type { LocalDate } from "@/lib/dates/local-date";
import { instantToLocal, type LocalTime, rangeOfDays } from "@/lib/dates/zoned";
import { daysOf } from "@/modules/tasks/domain/calendar";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import type { StoredTask } from "../../tasks/store/task-state";

/*
 * Where things are in the hours of a day. Everything is counted in minutes that really pass from the first moment of the day,
 * so a day on which the clocks change has 23 or 25 hours, and each task is there once. One minute is one pixel.
 */

const MINUTE = 60_000;
const HOUR = 60;
const MORNING = "08:00";

/** An hour with what the clocks show when it begins. `isRepeated` if they show that twice on this day. */
export type Hour = { at: Date; time: LocalTime; top: number; height: number; isRepeated: boolean };

export type DayHours = { start: Date; end: Date; minutes: number; hours: Hour[] };

export function hoursOf(day: LocalDate, timeZone: string): DayHours {
  const { start, end } = rangeOfDays(day, day, timeZone);
  const minutes = (end.getTime() - start.getTime()) / MINUTE;
  const hours = Array.from({ length: Math.ceil(minutes / HOUR) }, (_, index) => {
    const top = index * HOUR;
    const at = new Date(start.getTime() + top * MINUTE);
    return { at, time: instantToLocal(at, timeZone).time, top, height: Math.min(HOUR, minutes - top) };
  });
  const isRepeated = ({ time }: { time: LocalTime }) => hours.filter((other) => other.time === time).length > 1;
  return { start, end, minutes, hours: hours.map((hour) => ({ ...hour, isRepeated: isRepeated(hour) })) };
}

/** How far into the day a moment is. One outside the day counts as its beginning or its end. */
export const minuteOf = ({ start, minutes }: DayHours, at: Date): number =>
  Math.min(Math.max((at.getTime() - start.getTime()) / MINUTE, 0), minutes);

/** The tasks of a day, apart: those above the hours, also timed ones that take the whole day, and those in the hours. */
export function splitDay(
  tasks: StoredTask[],
  day: LocalDate,
  timeZone: string,
): { allDay: StoredTask[]; timed: StoredTask[] } {
  const isAllDay = (task: StoredTask) => {
    if (!task.dueAt) return true;
    const days = daysOf(task, timeZone);
    return days !== null && days.from < day && day < days.to;
  };
  return { allDay: tasks.filter(isAllDay), timed: tasks.filter((task) => !isAllDay(task)) };
}

type Place = { top: number; height: number; column: number; columns: number };

/** A task, or the button for those that have no column of their own. `tasks` are then all that overlap there. */
export type Box = Place &
  ({ kind: "task"; task: StoredTask } | { kind: "more"; tasks: StoredTask[]; hiddenCount: number; at: Date });

type Item = { task: StoredTask; top: number; bottom: number; column: number };

/** The first column that is free from `top` on. `ends` has where each column is taken to, and gets the new end. */
function takeColumn(ends: number[], { top, bottom }: { top: number; bottom: number }): number {
  const free = ends.findIndex((end) => end <= top);
  const column = free === -1 ? ends.length : free;
  ends[column] = bottom;
  return column;
}

/** Puts tasks that overlap, directly or through others, into columns that are equally wide. */
function placeGroup(items: Item[], { start }: DayHours, maxColumns: number): Box[] {
  const count = Math.max(...items.map(({ column }) => column)) + 1;
  const columns = Math.min(count, maxColumns);
  const lastShown = count > maxColumns ? maxColumns - 2 : columns - 1;
  const hidden = items.filter(({ column }) => column > lastShown);
  const boxes: Box[] = items
    .filter(({ column }) => column <= lastShown)
    .map(({ task, top, bottom, column }) => ({ kind: "task", task, top, height: bottom - top, column, columns }));
  if (hidden.length === 0) return boxes;
  const top = Math.min(...hidden.map((item) => item.top));
  const bottom = Math.max(...hidden.map((item) => item.bottom));
  return [
    ...boxes,
    {
      kind: "more",
      tasks: items.map(({ task }) => task),
      hiddenCount: hidden.length,
      at: new Date(start.getTime() + top * MINUTE),
      top,
      height: bottom - top,
      column: maxColumns - 1,
      columns,
    },
  ];
}

/** When a timed task begins: at its start, or when it is due if it has none. */
export const beginOf = ({ startAt, dueAt }: TaskDates): Date | null => (startAt && dueAt && startAt < dueAt ? startAt : dueAt);

/**
 * Where the timed tasks of a day go. A task without a length, or with a short one, still has `minHeight`, and moves up
 * where that would go past the end of the day. Tasks that overlap are side by side. If that needs more than `maxColumns`,
 * the last column says how many there are besides.
 */
export function placeTasks(
  timed: StoredTask[],
  hours: DayHours,
  { minHeight, maxColumns }: { minHeight: number; maxColumns: number },
): Box[] {
  const items = timed
    .flatMap((task) => {
      if (!task.dueAt) return [];
      const start = minuteOf(hours, beginOf(task) ?? task.dueAt);
      const height = Math.max(minuteOf(hours, task.dueAt) - start, minHeight);
      const top = Math.max(0, Math.min(start, hours.minutes - height));
      return [{ task, start, top, bottom: Math.min(top + height, hours.minutes), column: 0 }];
    })
    .sort((a, b) => a.start - b.start || b.bottom - b.top - (a.bottom - a.top) || (a.task.id < b.task.id ? -1 : 1));

  const groups: Item[][] = [];
  let ends: number[] = [];
  for (const item of items) {
    const group = groups.at(-1);
    if (group && item.top < Math.max(...ends)) {
      group.push(item);
    } else {
      groups.push([item]);
      ends = [];
    }
    item.column = takeColumn(ends, item);
  }
  return groups.flatMap((group) => placeGroup(group, hours, maxColumns));
}

export const isIn = ({ start, end }: DayHours, now: Date) => now >= start && now < end;

/** The number of the hour to begin with in a list of them: the one that it is now, or on another day the one at 08:00. */
export function startHour(day: DayHours, now: Date): number {
  const isLater = (hour: Hour) => (isIn(day, now) ? hour.at > now : hour.time > MORNING);
  const later = day.hours.findIndex(isLater);
  return Math.max(0, (later === -1 ? day.hours.length : later) - 1);
}

/** The minute at the top when the hours open: an hour before now, or on another day 08:00 or the first task before it. */
export function firstMinute(day: DayHours, now: Date, timed: StoredTask[]): number {
  if (isIn(day, now)) return Math.max(0, minuteOf(day, now) - HOUR);
  const tops = timed.flatMap((task) => {
    const begin = beginOf(task);
    return begin ? [minuteOf(day, begin)] : [];
  });
  return Math.min(startHour(day, now) * HOUR, ...tops);
}
