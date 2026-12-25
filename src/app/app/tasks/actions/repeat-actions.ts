"use server";

import type { OutOfDate, ServiceResult } from "@/lib/service-result";
import { requireSession } from "@/modules/auth/service/session";
import type { TaskDates } from "@/modules/tasks/domain/schedule";
import type { ListedTask } from "@/modules/tasks/domain/tasks";
import { changeLaterOccurrences } from "@/modules/tasks/service/change-repeats";
import { completeOccurrence, removeRepeat, skipOccurrence, startRepeat } from "@/modules/tasks/service/repeats";
import type { SaveResult } from "./save-result";

/*
 * What happens to repeating tasks. As in `actions.ts`, the services check the input. They answer with the task as it is
 * afterwards, because its next date and the ids of new tasks are theirs to say.
 */

type Changed = { task?: ListedTask; made?: ListedTask | null };

async function save(run: (userId: string) => Promise<ServiceResult<Changed> | OutOfDate>): Promise<SaveResult> {
  const { userId } = await requireSession();
  const result = await run(userId);
  return result.ok ? { status: "saved", task: result.task, made: result.made } : { status: result.error };
}

/** `occurrenceDate` is the original date of the occurrence, and `changeId` is for `undoTaskDates`. */
type OccurrenceInput = { id: string; occurrenceDate: string; changeId: string };

export async function completeTaskOccurrence(input: OccurrenceInput): Promise<SaveResult> {
  return save(async (userId) => {
    const result = await completeOccurrence(userId, input);
    return result.ok ? { ok: true, task: result.task, made: result.copy } : result;
  });
}

export async function skipTaskOccurrence(input: OccurrenceInput): Promise<SaveResult> {
  return save((userId) => skipOccurrence(userId, input));
}

/** `rule` is RFC 5545 text. */
export async function startTaskRepeat(input: { id: string; rule: string }): Promise<SaveResult> {
  return save((userId) => startRepeat(userId, input));
}

/** Changes one occurrence and all later ones. From a later one, they become a task of their own with the id `newTaskId`. */
export async function changeTaskRepeat(
  input: { id: string; occurrenceDate: string; rule: string; newTaskId?: string } & TaskDates,
): Promise<SaveResult> {
  return save(async (userId) => {
    const result = await changeLaterOccurrences(userId, input);
    return result.ok ? { ok: true, task: result.task, made: result.newTask } : result;
  });
}

export async function stopTaskRepeat(input: { id: string }): Promise<SaveResult> {
  return save((userId) => removeRepeat(userId, input));
}
