import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { invalidInput, notFound, type ServiceResult } from "@/lib/service-result";
import { deleteEmptyColumn, hasList, lockColumnList } from "@/modules/lists/service/in-transaction";
import { clearColumn, countOpenByColumn, findFirstOfColumns } from "../db/board-queries";
import type { OpenCursor, TaskPage } from "./task-pages";

/** Fewer than on a page of a list, because a board starts with one for each of its columns. */
export const FIRST_IN_COLUMN = 50;

/** The start of a column. `columnId` is `null` for the tasks in no column. */
export type ColumnStart = TaskPage<OpenCursor> & { columnId: string | null; count: number };

const listSchema = z.object({ listId: z.uuidv7() });
const idSchema = z.object({ id: z.uuidv7() });

/** The first open tasks of each column of a list. Columns without any are left out. `getOpenTasks` gives the rest. */
export async function getBoard(userId: string, input: unknown): Promise<ServiceResult<{ columns: ColumnStart[] }>> {
  const parsed = listSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { listId } = parsed.data;

  const db = getDb();
  const [listExists, tasks, counts] = await Promise.all([
    hasList(db, userId, listId),
    findFirstOfColumns(db, userId, listId, FIRST_IN_COLUMN + 1),
    countOpenByColumn(db, userId, listId),
  ]);
  if (!listExists) return notFound;
  const columns = counts.map(({ columnId, count }) => {
    // One more than fits, if there are more.
    const found = tasks.filter((task) => task.columnId === columnId);
    const page = found.slice(0, FIRST_IN_COLUMN);
    const last = page.at(-1);
    const next = found.length > FIRST_IN_COLUMN && last ? { position: last.position, id: last.id } : null;
    return { columnId, count, tasks: page, next };
  });
  return { ok: true, columns };
}

/** Deletes a column and keeps its tasks, in no column and in the same order. */
export async function deleteColumn(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = idSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id } = parsed.data;

  return getDb().transaction(async (tx) => {
    // With the lock, no task can move into the column between these two steps.
    const listId = await lockColumnList(tx, userId, id);
    if (!listId) return notFound;
    await clearColumn(tx, userId, listId, id);
    return (await deleteEmptyColumn(tx, userId, id)) ? { ok: true } : notFound;
  });
}
