import type { LocalDate } from "@/lib/dates/local-date";
import { daysOf } from "@/modules/tasks/domain/calendar";
import { rowKey } from "../../tasks/store/repeat-state";
import type { StoredTask } from "../../tasks/store/task-state";

/** How many rows of tasks a day has. With more tasks than that, "+N more" takes the last one. */
export const ROWS = 3;

/** A task in one week of the month, over `span` days from `column`. */
export type Bar = {
  task: StoredTask;
  row: number;
  column: number;
  span: number;
  /** Whether the task goes on before and after the bar: in another week, or on a day that has no room for it. */
  startsBefore: boolean;
  endsAfter: boolean;
};

/**
 * Where the tasks of a week go. Each day shows all of its tasks if there are up to three, and otherwise two. `hidden` is
 * how many of a day are left. Tasks of several days come first and keep their row from day to day. `tasksOn` has the
 * tasks of a day in the order of `tasksByDay`.
 */
export function weekSlots(
  week: (LocalDate | null)[],
  tasksOn: (day: LocalDate) => StoredTask[],
  timeZone: string,
): { bars: Bar[]; hidden: number[] } {
  const bars: Bar[] = [];
  /** The bars that reach the day before, by the key of their task. */
  let open = new Map<string, Bar>();

  const hidden = week.map((day, column) => {
    const tasks = day ? tasksOn(day) : [];
    const rowCount = tasks.length > ROWS ? ROWS - 1 : ROWS;
    const isTaken = new Set<number>();
    const reached = new Map<string, Bar>();
    const long: StoredTask[] = [];
    const short: StoredTask[] = [];
    for (const task of tasks) {
      const bar = open.get(rowKey(task));
      if (bar && bar.row < rowCount) {
        bar.span += 1;
        isTaken.add(bar.row);
        reached.set(rowKey(task), bar);
        continue;
      }
      const days = daysOf(task, timeZone);
      (days && days.from < days.to ? long : short).push(task);
    }

    const waiting = [...long, ...short];
    for (let row = 0; row < rowCount; row++) {
      const task = isTaken.has(row) ? undefined : waiting.shift();
      if (!task || !day) continue;
      const startsBefore = (daysOf(task, timeZone)?.from ?? day) < day;
      const bar = { task, row, column, span: 1, startsBefore, endsAfter: false };
      bars.push(bar);
      reached.set(rowKey(task), bar);
    }
    open = reached;
    return waiting.length;
  });

  for (const bar of bars) {
    const lastDay = week[bar.column + bar.span - 1];
    const days = daysOf(bar.task, timeZone);
    bar.endsAfter = Boolean(lastDay && days && days.to > lastDay);
  }
  return { bars, hidden };
}
