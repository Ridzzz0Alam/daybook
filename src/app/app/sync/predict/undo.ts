import type { LocalDate } from "@/lib/dates/local-date";
import type { StoredRepeat } from "@/modules/tasks/domain/repeats";
import type { TaskDates } from "@/modules/tasks/domain/schedule";

export type Tick = { id: string; completedAt: string };

/** What a task was before one of its occurrences was completed or skipped, or before its repeat was ended or its dates removed. The server keeps the same. */
export type Undo = {
  changeId: string;
  /** The dates of the task since that change, and how it repeats, as text. As long as it has them, nothing else happened to its dates. Its clock would not do: the server can give it another one. */
  after: string;
  listId: string;
  dates: TaskDates;
  /** `null`: it had dates and no longer repeated when `removeDates` arrived. */
  repeat: StoredRepeat | null;
  /** The ticked subtasks, or `null` if the change left them alone. */
  ticks: Tick[] | null;
  /** The original date of the occurrence that it made a completed copy of. The device does not know the id of the copy. */
  copyOf: LocalDate | null;
  /** Whether it completed the task itself, because no occurrence was left. */
  isFinished: boolean;
};

/** By task, only for the latest change. `null`: something else happened to its dates since, so there is nothing to undo. */
export type Undos = ReadonlyMap<string, Undo | null>;
