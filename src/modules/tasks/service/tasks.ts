import { z } from "zod";
import { type Db, getDb } from "@/lib/db/client";
import { moveTargetSchema } from "@/lib/db/ordering";
import { invalidInput, notFound, type ServiceResult } from "@/lib/service-result";
import { lockLists } from "@/modules/lists/service/in-transaction";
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
import { notesSchema, prioritySchema, type Task, titleSchema } from "../domain/tasks";

const createSchema = z.object({ id: z.uuidv7(), listId: z.uuidv7(), title: titleSchema });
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
const moveSchema = z.object({ id: z.uuidv7(), target: moveTargetSchema });
const moveToListSchema = z.object({ id: z.uuidv7(), listId: z.uuidv7() });

/**
 * Runs `work` in a transaction that has locked the task's list, and `alsoLock`. Which list that is, is only certain
 * under its lock. If the task moved to another list in between, this starts again: locking one more list now could be
 * out of id order, and so could deadlock.
 */
async function withLockedTask<Data extends object>(
  userId: string,
  taskId: string,
  work: (tx: Db, task: Task) => Promise<ServiceResult<Data>>,
  alsoLock: string[] = [],
): Promise<ServiceResult<Data>> {
  const db = getDb();
  for (;;) {
    const seen = await findTask(db, userId, taskId);
    if (!seen) return notFound;
    const result = await db.transaction(async (tx) => {
      const locked = await lockLists(tx, userId, [seen.listId, ...alsoLock]);
      const task = await findTask(tx, userId, taskId);
      if (task && task.listId !== seen.listId) return "moved";
      return locked && task ? work(tx, task) : notFound;
    });
    if (result !== "moved") return result;
  }
}

/** Adds a task at the top of a list. The id comes from the client, so sending the same request twice adds one task. */
export async function createTask(userId: string, input: unknown): Promise<ServiceResult<{ task: Task }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, listId, title } = parsed.data;

  return getDb().transaction(async (tx) => {
    if (!(await lockLists(tx, userId, [listId]))) return notFound;
    const position = await findTaskPosition(tx, userId, { listId, parentId: null }, { place: "start" });
    return position ? addTask(tx, userId, { id, listId, parentId: null, title, position }) : notFound;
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
): Promise<ServiceResult<{ task: Task }>> {
  const saved = (await insertTask(tx, userId, task)) ?? (await findTask(tx, userId, task.id));
  return saved ? { ok: true, task: saved } : notFound;
}

/** Changes the title, notes or priority: those that are given. */
export async function editTask(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = editSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, ...change } = parsed.data;
  return (await updateTask(getDb(), userId, id, change)) ? { ok: true } : notFound;
}

/** Completes a task and its open subtasks. Does nothing to a task that is already completed. */
export async function completeTask(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id } = parsed.data;

  return getDb().transaction(async (tx) => {
    const now = new Date();
    // The task before its subtasks, as in `moveTaskToList`: the same order everywhere rules out deadlocks.
    if (await completeOpenTask(tx, userId, id, now)) {
      await completeOpenSubtasks(tx, userId, id, now);
      return { ok: true };
    }
    return (await findTask(tx, userId, id)) ? { ok: true } : notFound;
  });
}

/** Reopens a task, at the place it had. Its subtasks stay completed. */
export async function reopenTask(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  return (await reopenTaskRow(getDb(), userId, parsed.data.id)) ? { ok: true } : notFound;
}

/** Moves a task within its list, or a subtask within its parent. Writes one row. */
export async function moveTask(userId: string, input: unknown): Promise<ServiceResult<{ position: string }>> {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, target } = parsed.data;

  return withLockedTask(userId, id, async (tx, task) => {
    const position = await findTaskPosition(tx, userId, task, target, id);
    if (!position) return notFound;
    return (await updateTask(tx, userId, id, { position })) ? { ok: true, position } : notFound;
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
