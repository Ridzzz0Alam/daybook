import { z } from "zod";
import { type Db, getDb } from "@/lib/db/client";
import { moveTargetSchema } from "@/lib/db/ordering";
import { invalidInput, notFound, type OutOfDate, type ServiceResult } from "@/lib/service-result";
import { hasColumn, lockLists } from "@/modules/lists/service/in-transaction";
import {
  completeOpenSubtasks,
  completeOpenTask,
  findTask,
  findTaskPosition,
  insertTask,
  reopenTaskRow,
  updateSubtasksList,
  updateTask,
  updateTaskList,
} from "../db/queries";
import { saveRepeat } from "../db/repeat-queries";
import { newRepeat, ruleSchema, startOfRepeat, type StoredRepeat } from "../domain/repeats";
import { dateFields, hasDates, NO_DATES, refuseWrongDates } from "../domain/schedule";
import { notesSchema, prioritySchema, type Task, titleSchema } from "../domain/tasks";
import { withLockedTask } from "./locked-task";
import { completeOccurrence } from "./repeats";
import { saveSnapshot } from "./undo-schedule";

const columnSchema = z.uuidv7().nullable();
/** The title of a new task as it was typed, with the words for its date. `changeId` is for `undoDates`. */
const typedSchema = z.object({ changeId: z.uuidv7(), title: titleSchema });
const createSchema = z
  .object({
    id: z.uuidv7(),
    listId: z.uuidv7(),
    title: titleSchema,
    columnId: columnSchema.default(null),
    place: z.enum(["start", "end"]).default("start"),
    typed: typedSchema.optional(),
    /** RFC 5545 text, for a task that repeats from its due date on. */
    rule: ruleSchema.optional(),
    ...dateFields,
  })
  .superRefine(refuseWrongDates);
const createSubtaskSchema = z.object({ id: z.uuidv7(), parentId: z.uuidv7(), title: titleSchema });
const editSchema = z
  .object({
    id: z.uuidv7(),
    title: titleSchema.optional(),
    notes: notesSchema.optional(),
    priority: prioritySchema.optional(),
  })
  .refine(({ title, notes, priority }) => title !== undefined || notes !== undefined || priority !== undefined);
const idSchema = z.object({ id: z.uuidv7() });
const completeSchema = z.object({ id: z.uuidv7(), occurrenceDate: z.unknown().optional() });
const moveSchema = z
  .object({ id: z.uuidv7(), target: moveTargetSchema.optional(), columnId: columnSchema.optional() })
  .refine(({ target, columnId }) => target !== undefined || columnId !== undefined);
const moveToListSchema = z.object({ id: z.uuidv7(), listId: z.uuidv7() });

/**
 * Adds a task, with or without dates, at the top of a list or, as a board does, at its end and in a column. The id comes
 * from the client, so sending the same request twice adds one task. With `typed`, `undoDates` can turn the date back into text.
 * With a `rule`, the task repeats. Its due date moves to the first one that fits, as in `startRepeat`.
 */
export async function createTask(userId: string, input: unknown): Promise<ServiceResult<{ task: Task }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { place, typed, rule, ...task } = parsed.data;
  const { listId, columnId } = task;
  const dates = { ...NO_DATES, ...task };
  const start = rule ? startOfRepeat(rule, dates) : null;
  if (rule && !start) return { ok: false, error: "invalid", fields: [hasDates(dates) ? "rule" : "dueDate"] };
  const repeat = rule && start ? newRepeat(rule, start) : null;

  return getDb().transaction(async (tx) => {
    if (!(await lockLists(tx, userId, [listId]))) return notFound;
    if (columnId && !(await hasColumn(tx, userId, listId, columnId))) return notFound;
    const position = await findTaskPosition(tx, userId, { listId, parentId: null }, { place });
    return position ? addTask(tx, userId, { ...task, ...start?.dates, parentId: null, position }, { typed, repeat }) : notFound;
  });
}

/** Adds a subtask after the others. A subtask cannot have subtasks: as a parent, it answers `not_found`. */
export async function createSubtask(userId: string, input: unknown): Promise<ServiceResult<{ task: Task }>> {
  const parsed = createSubtaskSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, parentId, title } = parsed.data;

  return withLockedTask(userId, parentId, async (tx, parent) => {
    if (parent.parentId) return notFound;
    const group = { listId: parent.listId, parentId };
    const position = await findTaskPosition(tx, userId, group, { place: "end" });
    return position ? addTask(tx, userId, { ...group, id, title, position }) : notFound;
  });
}

async function addTask(
  tx: Db,
  userId: string,
  task: Parameters<typeof insertTask>[2],
  { typed, repeat }: { typed?: z.infer<typeof typedSchema>; repeat?: StoredRepeat | null } = {},
): Promise<ServiceResult<{ task: Task }>> {
  const added = await insertTask(tx, userId, task);
  if (added && repeat) await saveRepeat(tx, userId, task.id, repeat, { ...NO_DATES, ...added });
  if (added && typed) {
    const titles = { typed: typed.title, saved: added.title };
    const rest = { repeat: null, ticks: null, copyId: null, isFinished: false, titles };
    await saveSnapshot(tx, userId, { ...added, ...NO_DATES }, typed.changeId, rest);
  }
  const saved = repeat || !added ? await findTask(tx, userId, task.id) : added;
  return saved ? { ok: true, task: saved } : notFound;
}

/** Changes the title, notes or priority: those that are given. */
export async function editTask(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, ...change } = parsed.data;
  return (await updateTask(getDb(), userId, id, change)) ? { ok: true } : notFound;
}

/**
 * Completes a task and its open subtasks. Does nothing to a task that is already completed. For a repeating task, the
 * input must say which occurrence, as for `completeOccurrence`: without that, a request that arrives twice would complete
 * two of them.
 */
export async function completeTask(userId: string, input: unknown): Promise<ServiceResult | OutOfDate> {
  const parsed = completeSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, occurrenceDate } = parsed.data;
  if (occurrenceDate !== undefined) return completeOccurrence(userId, input);

  return getDb().transaction(async (tx) => {
    const now = new Date();
    // The task before its subtasks, as in `moveTaskToList`: the same order everywhere rules out deadlocks.
    if (await completeOpenTask(tx, userId, id, now)) {
      await completeOpenSubtasks(tx, userId, id, now);
      return { ok: true };
    }
    const task = await findTask(tx, userId, id);
    if (!task) return notFound;
    return task.completedAt ? { ok: true } : { ok: false, error: "invalid", fields: ["occurrenceDate"] };
  });
}

/**
 * Reopens a task, at the place it had. Its subtasks stay completed. A completed occurrence becomes an ordinary task with
 * its date, which does not repeat.
 */
export async function reopenTask(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id } = parsed.data;
  return getDb().transaction(async (tx) => ((await reopenTaskRow(tx, userId, id)) ? { ok: true } : notFound));
}

/**
 * Moves a task within its list, or a subtask within its parent. With `columnId`, the task also goes to that column of its
 * list's board, or to none for `null`; without a `target` it then keeps its place. Writes one row.
 */
export async function moveTask(userId: string, input: unknown): Promise<ServiceResult<{ position: string }>> {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, target, columnId } = parsed.data;

  return withLockedTask(userId, id, async (tx, task) => {
    if (columnId !== undefined && task.parentId) return notFound;
    // The lock keeps the column from being deleted before the task is in it.
    if (columnId && !(await hasColumn(tx, userId, task.listId, columnId))) return notFound;
    const position = target ? await findTaskPosition(tx, userId, task, target, id) : task.position;
    if (!position) return notFound;
    return (await updateTask(tx, userId, id, { position, columnId })) ? { ok: true, position } : notFound;
  });
}

/**
 * Moves a task and its subtasks to the top of another list. If it is already in that list, it stays where it is. A
 * subtask stays with its parent, so for one this answers `not_found`.
 */
export async function moveTaskToList(userId: string, input: unknown): Promise<ServiceResult<{ position: string }>> {
  const parsed = moveToListSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, listId } = parsed.data;

  return withLockedTask(
    userId,
    id,
    async (tx, task) => {
      if (task.parentId) return notFound;
      if (task.listId === listId) return { ok: true, position: task.position };
      const position = await findTaskPosition(tx, userId, { listId, parentId: null }, { place: "start" });
      if (!position) return notFound;
      await updateTaskList(tx, userId, id, { listId, position });
      await updateSubtasksList(tx, userId, id, listId);
      return { ok: true, position };
    },
    [listId],
  );
}
