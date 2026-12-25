import type { LocalDate } from "@/lib/dates/local-date";
import { type DayRange, overdueTasks, tasksByDay } from "@/modules/tasks/domain/calendar";
import type { StoredTask } from "../../tasks/store/task-state";

export type Agenda = { overdue: StoredTask[]; days: { day: LocalDate; tasks: StoredTask[] }[] };

/**
 * What the agenda shows of these tasks: first the overdue ones, whatever their date, and then the days of the range that
 * have others. An agenda that begins after today has no overdue tasks.
 */
export function agendaOf(
  tasks: Iterable<StoredTask>,
  range: DayRange,
  { now, today, timeZone }: { now: Date; today: LocalDate; timeZone: string },
): Agenda {
  const all = [...tasks];
  const overdue = range.from <= today ? overdueTasks(all, { now, timeZone }) : [];
  const isAbove = new Set(overdue);
  return { overdue, days: tasksByDay(all.filter((task) => !isAbove.has(task)), range, timeZone) };
}
