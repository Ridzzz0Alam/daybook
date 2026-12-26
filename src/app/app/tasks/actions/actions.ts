"use server";

import type { MoveTarget } from "@/lib/db/ordering";
import type { OutOfDate, ServiceResult } from "@/lib/service-result";
import { requireSession } from "@/modules/auth/service/session";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import type { Priority } from "@/modules/tasks/domain/tasks";
import { removeDates, setDates, undoDates } from "@/modules/tasks/service/schedule";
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
  return result.ok ? { status: "saved", position: result.position } : { status: result.error };
}

const positionOf = <Data extends { task: { position: string } }>(
  result: ServiceResult<Data>,
): ServiceResult<{ position: string }> => (result.ok ? { ok: true, position: result.task.position } : result);

/** `typed` is the title with the words for the date in it. Its `changeId` lets `undoTaskDates` put that back. `rule` is RFC 5545 text. */
export async function addTask(
  input: {
    id: string;
    listId: string;
    title: string;
    columnId?: string | null;
    place?: "start" | "end";
    typed?: { changeId: string; title: string };
    rule?: string;
  } & Partial<TaskDates>,
): Promise<SaveResult> {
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
  /** Only for the copy on the device: the clock of the notes that the user had. */
  basedOn?: string | null;
}): Promise<SaveResult> {
  return save((userId) => editTask(userId, input));
}

/** Gives a task these dates in place of all it had. With `rule`, RFC 5545 text, it repeats from then on. */
export async function changeTaskDates(input: { id: string; rule?: string } & TaskDates): Promise<SaveResult> {
  return save((userId) => setDates(userId, input));
}

export async function removeTaskDates(input: { id: string; changeId: string }): Promise<SaveResult> {
  return save((userId) => removeDates(userId, input));
}

/** Undoes the removal, or turns the typed date of a new task into text: what had the same `changeId`. */
export async function undoTaskDates(input: { id: string; changeId: string }): Promise<SaveResult> {
  return save((userId) => undoDates(userId, input));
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
