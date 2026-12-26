import { todayIn } from "@/lib/dates/zoned";
import type { ActionPushed } from "@/modules/sync/domain/protocol";
import type { Moment } from "@/modules/sync/domain/store";
import { endBefore, moveOnly, startAgain } from "@/modules/tasks/domain/change-repeats";
import { laterSchema, moveSchema, occurrenceSchema } from "@/modules/tasks/domain/occurrence-input";
import { findOccurrence, moveOn, seriesOf, shapeOf, type StoredRepeat, type Today, withOver } from "@/modules/tasks/domain/repeats";
import { datesIn, hasDates, NO_DATES, type TaskDates } from "@/modules/tasks/domain/schedule";
import type { Draft, TaskRow } from "./draft";
import { completedAt, datesOf, NEW_TASK, repeatIn, repeating, type TaskFields, withDates } from "./task-fields";
import type { Tick, Undo } from "./undo";

/*
 * The actions on one occurrence, as `runOccurrenceAction` and the services behind it do them. What happens to the occurrences is decided by the
 * same functions as on the server (`src/modules/tasks/domain/`).
 */

type Context = Moment & {
  draft: Draft;
  change: ActionPushed;
  task: TaskRow;
  today: Today;
  /** What "Undo" needs, if the change that it takes back is no longer waiting. */
  saved: Undo | undefined;
};

/** `copyId`: the task that it made. `false`: the server will refuse it. */
type Done = { copyId?: string } | false;

const ACTIONS: Partial<Record<string, (context: Context) => Done>> = {
  completeOccurrence: (context) => pass(context, "completed"),
  skipOccurrence: (context) => pass(context, "skipped"),
  moveOccurrence: move,
  changeLaterOccurrences: changeLater,
  endBeforeOccurrence: end,
  removeDates,
  undo,
};

export const isOccurrenceAction = (action: string): boolean => Object.hasOwn(ACTIONS, action);

/**
 * The server chooses the ids of completed copies and of all copies of subtasks, so the device cannot know them yet. Nothing can be sent about
 * these rows before the real ones are there.
 */
const GUESS = "guess ";
export const isGuess = (id: string): boolean => id.startsWith(GUESS);

/** The copy that the change with this id makes. */
export const guessedCopy = (changeId: string): string => GUESS + changeId;

const occurrenceClock = (date: unknown) => `occurrence:${String(date)}`;

export function applyOccurrenceAction(draft: Draft, change: ActionPushed, moment: Moment, timeZone: string, saved?: Undo): boolean {
  const id = String(change.input.id);
  const task = draft.task(id);
  if (!task || task.fields.trashed || task.fields.parentId) return false;
  // The server has done it, and only its answer did not arrive yet.
  if (task.clocks.dates === moment.hlc) return true;
  const { action, input } = change;
  const movedAt = task.clocks[occurrenceClock(input.occurrenceDate)];
  if (action === "moveOccurrence" && movedAt && movedAt >= moment.hlc) return true;

  const before = stateOf(draft, id);
  const today = { date: todayIn(moment.at, timeZone), timeZone };
  const done = ACTIONS[action]?.({ ...moment, draft, change, task, today, saved });
  if (!done) return false;
  const kept = draft.undos.get(id);
  if (kept?.changeId === change.id) draft.undos.set(id, { ...kept, after: datesAsText(draft, id) });
  stampChanged(draft, id, before, change, moment.hlc);
  if (done.copyId) {
    for (const copy of [done.copyId, ...draft.tasksBy("parent", done.copyId).map((each) => each.id)]) draft.stamp(copy, ["completed"], moment.hlc);
    draft.stamp(done.copyId, ["dates"], moment.hlc);
  }
  return true;
}

/** Written in one way, so that two can be compared. */
function datesAsText(draft: Draft, id: string): string {
  const fields = draft.task(id)?.fields;
  const stored = fields && repeatIn(fields);
  if (!fields) return "";
  return JSON.stringify([fields.occurrenceDate, stored ? repeating(stored, datesOf(fields)) : withDates(datesOf(fields))]);
}

/** What an action can change about a task. */
function stateOf(draft: Draft, id: string) {
  const row = draft.task(id);
  const stored = row && repeatIn(row.fields);
  const rows = row ? [row, ...draft.tasksBy("parent", id)] : [];
  return {
    dates: datesAsText(draft, id),
    occurrenceDate: stored?.occurrenceDate,
    completed: new Map(rows.map((each) => [each.id, each.fields.completedAt])),
  };
}

function stampChanged(draft: Draft, id: string, before: ReturnType<typeof stateOf>, { action, input }: ActionPushed, hlc: string): void {
  const after = stateOf(draft, id);
  // For the next occurrence all subtasks begin anew.
  const isNext = before.occurrenceDate !== after.occurrenceDate;
  const changed = [...after.completed].filter(([row, time]) => before.completed.get(row) !== time);
  if (before.dates === after.dates && changed.length === 0) return;
  const ticked = isNext ? [...after.completed].filter(([row, time]) => row !== id || before.completed.get(row) !== time) : changed;
  for (const [row] of ticked) draft.stamp(row, ["completed"], hlc);
  draft.stamp(id, ["dates", ...(action === "moveOccurrence" ? [occurrenceClock(input.occurrenceDate)] : [])], hlc);
  forgetPastMoves(draft, id);
}

/** Clocks of occurrences that are over would only pile up. */
function forgetPastMoves(draft: Draft, id: string): void {
  const row = draft.task(id);
  if (!row) return;
  const repeat = repeatIn(row.fields);
  const open = new Set(repeat?.touched.map((each) => occurrenceClock(each.originalDate)));
  const isPast = (key: string) =>
    key.startsWith("occurrence:") && !open.has(key) && (!repeat || key < occurrenceClock(repeat.repeatsFrom));
  draft.changeTask(id, {}, Object.fromEntries(Object.entries(row.clocks).filter(([key]) => !isPast(key))));
}

/** An open occurrence that the change names, or "over" or "unknown". */
function find({ fields }: TaskRow, occurrenceDate: string) {
  const stored = repeatIn(fields);
  return stored && { stored, found: findOccurrence(seriesOf(stored), occurrenceDate), isCurrent: occurrenceDate === stored.occurrenceDate };
}

function pass(context: Context, state: "completed" | "skipped"): Done {
  const { draft, change, task, today, at } = context;
  const input = occurrenceSchema.safeParse(change.input).data;
  if (!input) return false;
  const { id, occurrenceDate } = input;
  const named = find(task, occurrenceDate);
  if (!named) return task.fields.completed && {};
  const { stored, found, isCurrent } = named;
  if (found === "unknown") return false;
  if (found === "over") return {};

  const series = seriesOf(stored);
  const after = isCurrent ? moveOn(series, occurrenceDate, state, today) : null;
  const isFinished = after !== null && !after.next;
  const hasCopy = state === "completed" && !isFinished;
  const ticks = isCurrent ? ticksOf(draft, id) : null;
  keep(context, stored, { ticks, copyOf: hasCopy ? occurrenceDate : null, isFinished });

  const copyId = hasCopy ? guessedCopy(change.id) : undefined;
  if (copyId) {
    const position = draft.position(task.fields.listId, { place: "before", id }) ?? task.fields.position;
    const row = { position, occurrenceDate, ...withDates(found.dates), ...completedAt(at.toISOString()), repeatOf: id };
    copy(context, copyId, row, ticks ?? []);
  }
  if (!after) draft.changeTask(id, repeating({ ...stored, touched: withOver(series, occurrenceDate, state) }, datesOf(task.fields)));
  else if (after.next) {
    const { next, repeatsFrom, touched } = after;
    draft.changeTask(id, repeating({ ...stored, repeatsFrom, touched, occurrenceDate: next.originalDate }, next.dates));
    replaceTicks(draft, id, []);
  } else {
    draft.changeTask(id, { ...completedAt(at.toISOString()), rule: null, repeat: null });
    for (const { id: subtask, fields } of draft.tasksBy("parent", id)) {
      if (!fields.completed && !fields.trashed) draft.changeTask(subtask, completedAt(at.toISOString()));
    }
  }
  return { copyId };
}

/** Those in the trash too: a subtask that comes back from there must not have the tick of an earlier occurrence. */
const ticksOf = (draft: Draft, id: string): Tick[] =>
  draft.tasksBy("parent", id).flatMap(({ id: subtask, fields }) => (fields.completedAt ? [{ id: subtask, completedAt: fields.completedAt }] : []));

function replaceTicks(draft: Draft, id: string, ticks: Tick[]): void {
  const times = new Map(ticks.map((tick) => [tick.id, tick.completedAt]));
  for (const subtask of draft.tasksBy("parent", id)) draft.changeTask(subtask.id, completedAt(times.get(subtask.id) ?? null));
}

function keep({ draft, change, task }: Context, repeat: StoredRepeat | null, rest: Pick<Undo, "ticks" | "copyOf" | "isFinished">): void {
  const { listId } = task.fields;
  draft.undos.set(task.id, { changeId: change.id, after: "", listId, dates: datesOf(task.fields), repeat, ...rest });
}

/** Copies a task with its tags, and with its subtasks outside the trash. Ticked ones keep their time, and all others are as the copy. */
function copy({ draft, change, task }: Context, id: string, row: Partial<TaskFields>, ticks: Tick[]): void {
  const copied = ({ listId, title, notes, priority, columnId, position, tags }: TaskFields) => ({ ...NEW_TASK, listId, title, notes, priority, columnId, position, tags });
  const times = new Map(ticks.map((tick) => [tick.id, tick.completedAt]));
  draft.put({ entity: "task", id, fields: { ...copied(task.fields), ...row }, clocks: {} });
  for (const subtask of draft.tasksBy("parent", task.id)) {
    if (subtask.fields.trashed) continue;
    const fields: TaskFields = {
      ...copied(subtask.fields),
      ...completedAt(times.get(subtask.id) ?? row.completedAt ?? null),
      parentId: id,
      repeatOf: row.repeatOf ? subtask.id : null,
    };
    draft.put({ entity: "task", id: `${GUESS}${change.id} ${subtask.id}`, fields, clocks: {} });
  }
}

function move({ draft, change, task, today }: Context): Done {
  const input = moveSchema.safeParse(change.input).data;
  const named = input && find(task, input.occurrenceDate);
  if (!named || typeof named.found !== "object") return false;
  const { repeat, dates } = moveOnly(named.stored, input.occurrenceDate, datesIn(input), today);
  draft.changeTask(task.id, repeating(repeat, dates));
  // Ticks count for the current occurrence only.
  if (repeat.occurrenceDate !== named.stored.occurrenceDate) replaceTicks(draft, task.id, []);
  draft.undos.set(task.id, null);
  return {};
}

function changeLater(context: Context): Done {
  const { draft, change, task, today } = context;
  const input = laterSchema.safeParse(change.input).data;
  const named = input && find(task, input.occurrenceDate);
  if (!named) return false;
  const { occurrenceDate, rule, newTaskId } = input;
  const { stored, found: from, isCurrent } = named;
  if (typeof from !== "object") return newTaskId !== undefined && draft.task(newTaskId)?.fields.trashed === false && {};
  if (isCurrent === (newTaskId !== undefined)) return false;

  const dates: TaskDates = datesIn(input);
  const firstDay = shapeOf(dates)?.date ?? occurrenceDate;
  const completed = draft.tasksBy("copy", task.id).flatMap(({ fields }) => {
    const date = fields.completed ? fields.occurrenceDate : null;
    return date && date >= firstDay ? [date] : [];
  });
  const again = startAgain(stored, { from, dates, rule, completed }, today.timeZone);
  if (!again) return false;
  if (newTaskId) {
    const position = draft.position(task.fields.listId, { place: "after", id: task.id }) ?? task.fields.position;
    if (draft.task(newTaskId)) return false;
    copy(context, newTaskId, { position, ...repeating(again.repeat, again.dates) }, []);
    draft.changeTask(task.id, repeating(endBefore(stored, from, today.timeZone), datesOf(task.fields)));
  } else {
    draft.changeTask(task.id, repeating(again.repeat, again.dates));
    if (again.repeat.occurrenceDate !== again.repeat.startsOn) replaceTicks(draft, task.id, []);
  }
  draft.undos.set(task.id, null);
  return { copyId: newTaskId };
}

function end(context: Context): Done {
  const { draft, change, task, today } = context;
  const input = occurrenceSchema.safeParse(change.input).data;
  const named = input && find(task, input.occurrenceDate);
  if (!named || typeof named.found !== "object" || named.isCurrent) return false;
  keep(context, named.stored, { ticks: null, copyOf: null, isFinished: false });
  draft.changeTask(task.id, repeating(endBefore(named.stored, named.found, today.timeZone), datesOf(task.fields)));
  return {};
}

function removeDates(context: Context): Done {
  const { draft, task } = context;
  if (!hasDates(datesOf(task.fields))) return {};
  const stored = repeatIn(task.fields);
  keep(context, stored, { ticks: null, copyOf: null, isFinished: false });
  draft.changeTask(task.id, { ...withDates(NO_DATES), ...(stored ? { occurrenceDate: null } : {}) });
  return {};
}

function undo({ draft, change, task, saved }: Context): Done {
  const { id, fields } = task;
  const known = draft.undos.get(id);
  // One that is no longer waiting still counts if the dates are as it left them.
  const before = known === undefined && saved?.after === datesAsText(draft, id) ? saved : known;
  if (!before || before.changeId !== change.input.changeId || before.listId !== fields.listId) return false;
  const { repeat, dates, ticks, isFinished } = before;
  if (repeat && (isFinished ? !fields.completed || fields.occurrenceDate !== repeat.occurrenceDate : fields.completed)) return false;
  if (before.copyOf) {
    // An occurrence is completed once, and a copy that was reopened is no longer one.
    const made = draft.tasksBy("copy", id).find((each) => each.fields.occurrenceDate === before.copyOf);
    if (!made || made.fields.trashed || !made.fields.completed || made.fields.listId !== fields.listId) return false;
    for (const each of [...draft.tasksBy("parent", made.id), made]) draft.remove("task", each.id);
  }
  draft.changeTask(id, { ...(repeat ? repeating(repeat, dates) : withDates(dates)), ...(isFinished ? completedAt(null) : {}) });
  if (ticks) replaceTicks(draft, id, ticks);
  draft.undos.set(id, null);
  return {};
}
