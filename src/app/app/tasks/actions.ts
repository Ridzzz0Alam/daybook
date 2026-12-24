"use server";

import type { MoveTarget } from "@/lib/db/ordering";
import type { OutOfDate, ServiceResult } from "@/lib/service-result";
import { requireSession } from "@/modules/auth/service/session";
import type { Priority } from "@/modules/tasks/domain/tasks";
import { addTagToTask, removeTagFromTask } from "@/modules/tasks/service/task-tags";
import {
  completeTask,
  createSubtask,
  createTask,
  editTask,
  moveTask,
  moveTaskToList,
  reopenTask,
} from "@/modules/tasks/service/tasks";
import type { SaveResult } from "./save-result";

/**
 * The services check the input: a browser can send anything, whatever the types here say. Nothing refreshes the page,
 * because the browser's own store already shows the change. Unexpected errors are thrown, so `onRequestError` reports them.
 */
async function save(
  run: (userId: string) => Promise<ServiceResult<{ position?: string }> | OutOfDate>,
): Promise<SaveResult> {
  const { userId } = await requireSession();
  const result = await run(userId);
  if (result.ok) return { status: "saved", position: result.position };
  // No screen names an occurrence yet, so none has a message of its own for one that is out of date.
  return { status: result.error === "out_of_date" ? "invalid" : result.error };
}

const positionOf = <Data extends { task: { position: string } }>(
  result: ServiceResult<Data>,
): ServiceResult<{ position: string }> => (result.ok ? { ok: true, position: result.task.position } : result);

export async function addTask(input: {
  id: string;
  listId: string;
  title: string;
  columnId?: string | null;
  place?: "start" | "end";
}): Promise<SaveResult> {
  return save(async (userId) => positionOf(await createTask(userId, input)));
}

export async function addSubtask(input: { id: string; parentId: string; title: string }): Promise<SaveResult> {
  return save(async (userId) => positionOf(await createSubtask(userId, input)));
}

export async function changeTask(input: {
  id: string;
  title?: string;
  notes?: string;
  priority?: Priority;
}): Promise<SaveResult> {
  return save((userId) => editTask(userId, input));
}

export async function markCompleted(input: { id: string }): Promise<SaveResult> {
  return save((userId) => completeTask(userId, input));
}

export async function markOpen(input: { id: string }): Promise<SaveResult> {
  return save((userId) => reopenTask(userId, input));
}

export async function changeTaskPlace(input: {
  id: string;
  target?: MoveTarget;
  columnId?: string | null;
}): Promise<SaveResult> {
  return save((userId) => moveTask(userId, input));
}

export async function changeTaskList(input: { id: string; listId: string }): Promise<SaveResult> {
  return save((userId) => moveTaskToList(userId, input));
}

export async function putTagOnTask(input: { id: string; tagId: string }): Promise<SaveResult> {
  return save((userId) => addTagToTask(userId, input));
}

export async function takeTagOffTask(input: { id: string; tagId: string }): Promise<SaveResult> {
  return save((userId) => removeTagFromTask(userId, input));
}
