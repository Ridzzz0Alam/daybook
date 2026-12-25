import type { LocalDate } from "@/lib/dates/local-date";
import type { DayRange } from "@/modules/tasks/domain/calendar";
import { laterOccurrences } from "@/modules/tasks/domain/later-occurrences";
import { knownRepeat, laterRow } from "../../tasks/store/repeat-state";
import type { StoredTask } from "../../tasks/store/task-state";

/**
 * These tasks, each followed by a row for every later occurrence that is on these days, from today on. The task itself is
 * the current occurrence.
 */
export function withLaterOccurrences(
  tasks: Iterable<StoredTask>,
  range: DayRange,
  { today, timeZone }: { today: LocalDate; timeZone: string },
): StoredTask[] {
  return [...tasks].flatMap((task) => {
    const repeat = knownRepeat(task);
    if (!repeat || range.to < today) return [task];
    return [task, ...laterOccurrences(repeat, range, timeZone, today).map((occurrence) => laterRow(task, occurrence))];
  });
}
