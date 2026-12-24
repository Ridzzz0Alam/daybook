import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { invalidInput, notFound, type ServiceResult } from "@/lib/service-result";
import { hasColumn, hasList } from "@/modules/lists/service/in-transaction";
import { hasTag } from "@/modules/tags/service/in-transaction";
import {
  countCompleted,
  countOpenByList,
  findCompletedTasks,
  findOpenTasks,
  findSubtasks,
  findTaskDetail,
} from "../db/queries";
import { findRepeat } from "../db/repeat-queries";
import { countTagged, findTaggedTasks } from "../db/tag-queries";
import type { StoredRepeat } from "../domain/repeats";
import type { ListedTask, Task, TaskDetail } from "../domain/tasks";

export const PAGE_SIZE = 100;

/** Where the next page starts: after this row. A page is never "skip 100", which repeats or misses rows (plan.md). */
const openCursorSchema = z.object({ position: z.string().regex(/^[0-9A-Za-z]+$/), id: z.uuidv7() });
const completedCursorSchema = z.object({
  // A `Date` from code on the server, or its JSON form from a browser.
  completedAt: z.union([z.date(), z.iso.datetime().transform((text) => new Date(text))]),
  id: z.uuidv7(),
});

const taggedCursorSchema = z.object({ id: z.uuidv7() });

export type OpenCursor = z.infer<typeof openCursorSchema>;
export type CompletedCursor = z.infer<typeof completedCursorSchema>;
export type TaggedCursor = z.infer<typeof taggedCursorSchema>;

/** `next` is `null` on the last page. */
export type TaskPage<Cursor> = { tasks: ListedTask[]; next: Cursor | null };

const openPageSchema = z.object({
  listId: z.uuidv7(),
  columnId: z.uuidv7().nullable().optional(),
  after: openCursorSchema.optional(),
});
const completedPageSchema = z.object({ listId: z.uuidv7(), after: completedCursorSchema.optional() });
const taggedPageSchema = z.object({ tagId: z.uuidv7(), after: taggedCursorSchema.optional() });
const listSchema = z.object({ listId: z.uuidv7() });
const tagSchema = z.object({ tagId: z.uuidv7() });
const idSchema = z.object({ id: z.uuidv7() });

/** `rows` has one more than fits, if there is a next page. */
function toPage<Cursor>(rows: ListedTask[], cursorOf: (last: ListedTask) => Cursor): TaskPage<Cursor> {
  const tasks = rows.slice(0, PAGE_SIZE);
  const last = tasks.at(-1);
  return { tasks, next: rows.length > PAGE_SIZE && last ? cursorOf(last) : null };
}

/**
 * Open tasks of a list, in the user's order, without subtasks. With `columnId`, only those in that column of its board,
 * or in no column for `null`.
 */
export async function getOpenTasks(userId: string, input: unknown): Promise<ServiceResult<TaskPage<OpenCursor>>> {
  const parsed = openPageSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { listId, columnId, after } = parsed.data;

  const db = getDb();
  const [listExists, columnExists, rows] = await Promise.all([
    hasList(db, userId, listId),
    columnId ? hasColumn(db, userId, listId, columnId) : true,
    findOpenTasks(db, userId, { listId, columnId }, after, PAGE_SIZE + 1),
  ]);
  if (!listExists || !columnExists) return notFound;
  return { ok: true, ...toPage(rows, ({ position, id }) => ({ position, id })) };
}

/** Completed tasks of a list, most recently completed first, without subtasks. */
export async function getCompletedTasks(
  userId: string,
  input: unknown,
): Promise<ServiceResult<TaskPage<CompletedCursor>>> {
  const parsed = completedPageSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { listId, after } = parsed.data;

  const db = getDb();
  const [listExists, rows] = await Promise.all([
    hasList(db, userId, listId),
    findCompletedTasks(db, userId, listId, after, PAGE_SIZE + 1),
  ]);
  if (!listExists) return notFound;
  return {
    ok: true,
    ...toPage(rows, ({ completedAt, id }) => {
      if (!completedAt) throw new Error("An open task is on a page of completed tasks");
      return { completedAt, id };
    }),
  };
}

/** Tasks and subtasks with a tag, from every list, open and completed, newest first. */
export async function getTaggedTasks(userId: string, input: unknown): Promise<ServiceResult<TaskPage<TaggedCursor>>> {
  const parsed = taggedPageSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { tagId, after } = parsed.data;

  const db = getDb();
  const [tagExists, rows] = await Promise.all([
    hasTag(db, userId, tagId),
    findTaggedTasks(db, userId, tagId, after, PAGE_SIZE + 1),
  ]);
  return tagExists ? { ok: true, ...toPage(rows, ({ id }) => ({ id })) } : notFound;
}

/** How many tasks and subtasks have a tag, open and completed. */
export async function getTaggedTaskCount(userId: string, input: unknown): Promise<ServiceResult<{ count: number }>> {
  const parsed = tagSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { tagId } = parsed.data;

  const db = getDb();
  const [tagExists, count] = await Promise.all([hasTag(db, userId, tagId), countTagged(db, userId, tagId)]);
  return tagExists ? { ok: true, count } : notFound;
}

/** How many open tasks each list has, by list id and without subtasks. Lists without any are left out. */
export async function getOpenTaskCounts(userId: string): Promise<Record<string, number>> {
  const rows = await countOpenByList(getDb(), userId);
  return Object.fromEntries(rows.map(({ listId, count }) => [listId, count]));
}

/** How many completed tasks a list has, without subtasks. */
export async function getCompletedTaskCount(
  userId: string,
  input: unknown,
): Promise<ServiceResult<{ count: number }>> {
  const parsed = listSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { listId } = parsed.data;

  const db = getDb();
  const [listExists, count] = await Promise.all([hasList(db, userId, listId), countCompleted(db, userId, listId)]);
  return listExists ? { ok: true, count } : notFound;
}

/** One task or subtask with its notes and all its subtasks, open and completed. `repeat` is `null` if it does not repeat. */
export async function getTask(
  userId: string,
  input: unknown,
): Promise<ServiceResult<{ task: TaskDetail; subtasks: Task[]; repeat: StoredRepeat | null }>> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id } = parsed.data;

  const db = getDb();
  const [task, subtasks, repeat] = await Promise.all([
    findTaskDetail(db, userId, id),
    findSubtasks(db, userId, id),
    findRepeat(db, userId, id),
  ]);
  return task ? { ok: true, task, subtasks, repeat: repeat ?? null } : notFound;
}
