import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { invalidInput, notFound, type ServiceResult } from "@/lib/service-result";
import { holdTag } from "@/modules/tags/service/in-transaction";
import { findTask } from "../db/queries";
import { deleteTaskTag, holdLiveTask, insertTaskTag } from "../db/tag-queries";

const taskTagSchema = z.object({ id: z.uuidv7(), tagId: z.uuidv7() });

/** Puts a tag on a task or subtask. Doing it again changes nothing. */
export async function addTagToTask(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = taskTagSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, tagId } = parsed.data;

  return getDb().transaction(async (tx) => {
    if (!(await holdLiveTask(tx, userId, id)) || !(await holdTag(tx, userId, tagId))) return notFound;
    await insertTaskTag(tx, userId, id, tagId);
    return { ok: true };
  });
}

/** Takes a tag off a task. It is no error if the task does not have it, or if the tag is not there any more. */
export async function removeTagFromTask(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = taskTagSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, tagId } = parsed.data;

  const db = getDb();
  if (!(await findTask(db, userId, id))) return notFound;
  await deleteTaskTag(db, userId, id, tagId);
  return { ok: true };
}
