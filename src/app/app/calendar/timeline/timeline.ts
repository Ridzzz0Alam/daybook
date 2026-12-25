import { daysBetween, type LocalDate } from "@/lib/dates/local-date";
import type { ListOverview } from "@/modules/lists/domain/lists";
import { type DayRange, daysOf } from "@/modules/tasks/domain/calendar";
import { rowKey } from "../../tasks/store/repeat-state";
import type { StoredTask } from "../../tasks/store/task-state";
import { beginOf } from "../days/day-hours";

/* What the timeline shows, and where: pure. A column is a day of the range. */

export type TimelineBar = {
  task: StoredTask;
  /** All of its days, also those outside of the range. */
  days: DayRange;
  column: number;
  span: number;
  /** How many columns its title can take: up to the next bar in the row, or the end of the range. */
  room: number;
  /** Whether nothing comes after it in the row. */
  isLast: boolean;
  startsBefore: boolean;
  endsAfter: boolean;
};

/** A task with a row or, if its dates overlap because it repeats, with several. */
export type TimelineTask = { id: string; rows: TimelineBar[][] };
export type TimelineGroup = { listId: string; name: string; tasks: TimelineTask[] };

/** Room for a title after the last day, in rem. It is outside of the grid. */
export const AFTER_REM = 8;

type Placed = { task: StoredTask; days: DayRange; key: string };

/** The lists as the sidebar has them: the Inbox, those in folders, and the others. */
const inSidebar = ({ inbox, folders, lists }: ListOverview) => [
  inbox,
  ...folders.flatMap(({ id }) => lists.filter(({ folderId }) => folderId === id)),
  ...lists.filter(({ folderId }) => folderId === null),
];

function rowsOf(placed: Placed[], { from, to }: DayRange): TimelineBar[][] {
  const width = daysBetween(from, to) + 1;
  const rows: TimelineBar[][] = [];
  for (const { task, days } of placed) {
    const column = Math.max(0, daysBetween(from, days.from));
    const end = Math.min(width, daysBetween(from, days.to) + 1);
    const bar: TimelineBar = {
      task,
      days,
      column,
      span: end - column,
      room: width - column,
      isLast: true,
      startsBefore: days.from < from,
      endsAfter: days.to > to,
    };
    const isFree = (row: TimelineBar[]) => row.every((other) => other.column + other.span <= column);
    const row = rows.find(isFree);
    const before = row?.at(-1);
    if (before) {
      before.room = column - before.column;
      before.isLast = false;
    }
    if (row) row.push(bar);
    else rows.push([bar]);
  }
  return rows;
}

/**
 * The tasks on these days by list, those of a list by their start and then by when they are due. Lists without any are left
 * out. All dates of a repeating task share its row, also the completed ones.
 */
export function timelineOf(tasks: Iterable<StoredTask>, range: DayRange, overview: ListOverview, timeZone: string): TimelineGroup[] {
  const byList = new Map<string, Map<string, Placed[]>>();
  const placed = [...tasks]
    .flatMap((task): Placed[] => {
      const days = daysOf(task, timeZone);
      if (!days || days.from > range.to || days.to < range.from) return [];
      const [begin, due] = [beginOf(task), task.dueAt].map((instant) => instant?.toISOString() ?? "");
      return [{ task, days, key: [days.from, begin, days.to, due, rowKey(task)].join(" ") }];
    })
    .sort((a, b) => (a.key < b.key ? -1 : 1));
  for (const each of placed) {
    const { listId, repeatOf, id } = each.task;
    const inList = byList.get(listId) ?? new Map<string, Placed[]>();
    byList.set(listId, inList);
    const name = repeatOf ?? id;
    inList.set(name, [...(inList.get(name) ?? []), each]);
  }
  return inSidebar(overview).flatMap(({ id: listId, name }) => {
    const inList = byList.get(listId);
    return inList ? [{ listId, name, tasks: [...inList].map(([id, bars]) => ({ id, rows: rowsOf(bars, range) })) }] : [];
  });
}

/** The months of these days, each with its first column and how many it has. */
export function monthsOf(days: LocalDate[]): { first: LocalDate; count: number }[] {
  const months: { first: LocalDate; count: number }[] = [];
  for (const day of days) {
    const month = months.at(-1);
    if (month?.first.slice(0, 7) === day.slice(0, 7)) month.count += 1;
    else months.push({ first: day, count: 1 });
  }
  return months;
}
