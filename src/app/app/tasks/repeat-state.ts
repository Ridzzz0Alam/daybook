import type { LocalDate } from "@/lib/dates/local-date";
import { todayIn } from "@/lib/dates/zoned";
import { findOccurrence, moveOn, type Occurrence, seriesOf, type StoredRepeat, withOver } from "@/modules/tasks/domain/repeats";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import { isRepeating } from "@/modules/tasks/domain/tasks";
import { type Change, isCompleted, put, removeTask, type StoredTask, subtasksOf, type TaskState } from "./task-state";

/**
 * What a task repeats by, or `null` if it does not. `undefined` if the browser does not know: lists only say that a task
 * repeats, and what the browser has is no longer true once the task moved on elsewhere.
 */
export function knownRepeat(task: StoredTask): StoredRepeat | null | undefined {
  if (!isRepeating(task)) return null;
  return task.isLater || task.repeat?.occurrenceDate === task.occurrenceDate ? task.repeat : undefined;
}

/** Whether the occurrence that this task or row shows is being completed. Its box is checked, and takes no more presses. */
export const isCompleting = ({ occurrenceDate, completing }: StoredTask): boolean =>
  occurrenceDate !== null && completing !== undefined && completing.includes(occurrenceDate);

/**
 * The row or the detail of one open occurrence: the task with the dates of that one. Subtasks count for the current one
 * only. Nothing if that occurrence is over or not in the rule, or if the rule is not known.
 */
export function occurrenceOf(task: StoredTask, originalDate: LocalDate | null): StoredTask | null {
  if (!originalDate || originalDate === task.occurrenceDate) return task;
  const repeat = knownRepeat(task);
  const found = repeat && findOccurrence(seriesOf(repeat), originalDate);
  return found && typeof found === "object" ? laterRow(task, found) : null;
}

export const laterRow = (task: StoredTask, { originalDate, dates }: Occurrence): StoredTask => ({
  ...task,
  ...dates,
  occurrenceDate: originalDate,
  isLater: true,
  completedSubtaskCount: 0,
});

/**
 * Names a row where a task can have several, one for each occurrence. A completed occurrence has the name that it had while
 * it was open, so its row stays the same one, with the focus.
 */
export const rowKey = ({ id, repeatOf, occurrenceDate }: StoredTask): string =>
  occurrenceDate ? `${repeatOf ?? id} ${occurrenceDate}` : id;

/** Whether a row is about what is open beside it. `openRow` is the id of the task, or the `rowKey` of a later occurrence. */
export const isOpenRow = (task: StoredTask, openRow: string | null): boolean =>
  (task.isLater ? rowKey(task) : task.id) === openRow;

/** Gives subtasks another state, if they are known. The counts of their task follow. */
function withTicks(state: TaskState, parentId: string, tickOf: (subtask: StoredTask) => Date | null): TaskState {
  return subtasksOf(state, parentId).reduce((next, subtask) => {
    const completedAt = tickOf(subtask);
    return completedAt === subtask.completedAt ? next : put(next, subtask.id, { ...subtask, completedAt });
  }, state);
}

/**
 * Completing a task completes its open subtasks. Reopening it does not reopen them. A completed occurrence that is opened
 * again is an ordinary task, and so are its subtasks, as the server has it.
 */
export const completing = (id: string, completedAt: Date | null): Change => ({
  id,
  apply: (state) => {
    const task = state.tasks.get(id);
    if (!task || isCompleted(task) === (completedAt !== null)) return state;
    if (completedAt) {
      const next = withTicks(state, id, (subtask) => subtask.completedAt ?? completedAt);
      return put(next, id, { ...task, completedAt, completedSubtaskCount: task.subtaskCount });
    }
    const repeatOf = task.parentId ? task.repeatOf : null;
    const reopened = put(state, id, { ...task, completedAt, occurrenceDate: null, repeatOf });
    return subtasksOf(state, id)
      .filter((subtask) => subtask.repeatOf)
      .reduce((next, subtask) => put(next, subtask.id, { ...subtask, repeatOf: null }), reopened);
  },
});

type Passing = { occurrenceDate: LocalDate; state: "completed" | "skipped"; now: Date; timeZone: string };

type Passed =
  /** `dates` are the new ones of the task. There are none if a later occurrence was meant, or one that is over already. */
  | { repeat: StoredRepeat; dates: TaskDates | null }
  /** Nothing is left. */
  | "finished";

/** What the service does to the rule, worked out with the same functions. */
function pass(repeat: StoredRepeat, { occurrenceDate, state, now, timeZone }: Passing): Passed {
  const series = seriesOf(repeat);
  if (typeof findOccurrence(series, occurrenceDate) !== "object") return { repeat, dates: null };
  if (occurrenceDate !== repeat.occurrenceDate) {
    return { repeat: { ...repeat, touched: withOver(series, occurrenceDate, state) }, dates: null };
  }
  const { next, ...rest } = moveOn(series, occurrenceDate, state, { date: todayIn(now, timeZone), timeZone });
  if (!next) return "finished";
  return { repeat: { ...repeat, ...rest, occurrenceDate: next.originalDate }, dates: next.dates };
}

/** Shows a skipped occurrence at once, if the browser knows what comes next. */
function applySkip(state: TaskState, task: StoredTask, passing: Passing): TaskState {
  const repeat = knownRepeat(task);
  const passed = repeat && pass(repeat, passing);
  if (!passed) return state;
  if (passed === "finished") return completing(task.id, passing.now).apply(state);
  if (!passed.dates) return put(state, task.id, { ...task, repeat: passed.repeat });
  const next = withTicks(state, task.id, () => null);
  const { repeat: after, dates } = passed;
  const { occurrenceDate } = after;
  return put(next, task.id, { ...task, ...dates, repeat: after, occurrenceDate, completedSubtaskCount: 0 });
}

/**
 * Completes or skips one occurrence. While that is being saved, the box of a completed one is checked and nothing else
 * changes: what comes next then shows together with the completed occurrence, of which only the server knows the id.
 */
export const passing = (id: string, passed: Passing): Change => ({
  id,
  apply: (state) => {
    const task = state.tasks.get(id);
    if (!task || !isRepeating(task)) return state;
    if (passed.state === "skipped") return applySkip(state, task, passed);
    return put(state, id, { ...task, completing: [...(task.completing ?? []), passed.occurrenceDate] });
  },
  settle: (state, { task, made }) => {
    if (!task) return state;
    const before = state.tasks.get(id);
    const repeat = before && knownRepeat(before);
    const after = repeat && pass(repeat, passed);
    const { completedAt } = task;
    const isCurrent = before?.occurrenceDate === passed.occurrenceDate;
    const ticked = completedAt
      ? withTicks(state, id, (subtask) => subtask.completedAt ?? completedAt)
      : isCurrent
        ? withTicks(state, id, () => null)
        : state;
    const next = put(ticked, id, { ...before, ...task, repeat: after && after !== "finished" ? after.repeat : undefined });
    return made ? put(next, made.id, { ...next.tasks.get(made.id), ...made, parentTitle: null }) : next;
  },
});

/** A repeating task as it is before one of its occurrences is completed or skipped, for "Undo". */
export type Before = {
  task: StoredTask;
  /** When its subtasks were ticked, or `null` if the change is about a later occurrence and leaves them alone. */
  ticks: ReadonlyMap<string, Date | null> | null;
};

export function beforePassing(state: TaskState, id: string, occurrenceDate: LocalDate): Before | null {
  const task = state.tasks.get(id);
  if (!task) return null;
  const isCurrent = task.occurrenceDate === occurrenceDate;
  const ticks = isCurrent ? new Map(subtasksOf(state, id).map((subtask) => [subtask.id, subtask.completedAt])) : null;
  return { task, ticks };
}

/** Takes back that an occurrence was completed or skipped. `madeId` is the completed one that this made. */
export const restoring = (id: string, { task: before, ticks }: Before, madeId: string | undefined): Change => ({
  id,
  apply: (state) => {
    const task = state.tasks.get(id);
    if (!task) return state;
    const { dueDate, dueAt, startDate, startAt, timeZone, occurrenceDate, completedAt, repeat } = before;
    const restored = { dueDate, dueAt, startDate, startAt, timeZone, occurrenceDate, completedAt, repeat };
    const without = madeId ? removeTask(state, madeId) : state;
    if (!ticks) return put(without, id, { ...task, ...restored });
    const next = withTicks(without, id, (subtask) => ticks.get(subtask.id) ?? null);
    return put(next, id, { ...task, ...restored, completedSubtaskCount: before.completedSubtaskCount });
  },
});

/**
 * A new rule, or another one. The dialog stays open until it is saved, so nothing shows before that. `made` is the task
 * with the later occurrences if it was split. `repeats` are what the two then repeat by as far as the browser can tell:
 * they are read again, but the rule should not be gone until then.
 */
export const changingRule = (id: string, repeats: { task?: StoredRepeat; made?: StoredRepeat }): Change => ({
  id,
  apply: (state) => state,
  settle: (state, { task, made }) =>
    [
      { row: task, repeat: repeats.task },
      { row: made, repeat: repeats.made },
    ].reduce<TaskState>((next, { row, repeat }) => {
      return row ? put(next, row.id, { ...next.tasks.get(row.id), ...row, parentTitle: null, repeat }) : next;
    }, state),
});

/** The task keeps the dates of its current occurrence. This shows once it is saved too. */
export const stoppingRepeat = (id: string): Change => ({
  id,
  apply: (state) => state,
  settle: (state) => {
    const task = state.tasks.get(id);
    return task ? put(state, id, { ...task, occurrenceDate: null, repeat: null }) : state;
  },
});
