import type { Hlc } from "@/modules/sync/domain/hlc";
import type { StoredRepeat } from "@/modules/tasks/domain/repeats";
import type { TaskDates } from "@/modules/tasks/domain/schedule";

export type Tick = { id: string; completedAt: string };

/** What a repeating task was before one of its occurrences was completed or skipped, or before it was ended. The server keeps the same. */
export type Undo = {
  changeId: string;
  taskId: string;
  /** The clock of that change. As long as the dates of the task have it, nothing else happened to them. */
  hlc: Hlc;
  listId: string;
  dates: TaskDates;
  repeat: StoredRepeat;
  /** The ticked subtasks, or `null` if the change left them alone. */
  ticks: Tick[] | null;
  /** Whether it made a completed copy. */
  hasCopy: boolean;
  /** Whether it completed the task itself, because no occurrence was left. */
  isFinished: boolean;
};
