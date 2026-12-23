import { z } from "zod";
import { type Db, getDb } from "@/lib/db/client";
import { moveTargetSchema } from "@/lib/db/ordering";
import { invalidInput, notFound, type ServiceResult } from "@/lib/service-result";
import { findColumn, findColumnPosition, insertColumn, updateColumn } from "../db/column-queries";
import { type Column, nameSchema } from "../domain/lists";
import { lockColumnList, lockLists } from "./in-transaction";

/*
 * Deleting a column also changes its tasks, so `deleteColumn` is in the `tasks` module (ADR 0012).
 */

const createSchema = z.object({ id: z.uuidv7(), listId: z.uuidv7(), name: nameSchema });
const renameSchema = z.object({ id: z.uuidv7(), name: nameSchema });
const moveSchema = z.object({ id: z.uuidv7(), target: moveTargetSchema });

/** Adds a column after the others. The id comes from the client, so sending the same request twice adds one column. */
export async function createColumn(userId: string, input: unknown): Promise<ServiceResult<{ column: Column }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, listId, name } = parsed.data;

  return getDb().transaction(async (tx) => {
    if (!(await lockLists(tx, userId, [listId]))) return notFound;
    const position = await findColumnPosition(tx, userId, listId, { place: "end" });
    if (!position) return notFound;
    const column = (await insertColumn(tx, userId, { id, listId, name, position })) ?? (await findColumn(tx, userId, id));
    return column ? { ok: true, column } : notFound;
  });
}

/** Changes a column whose list is not in the trash, while nothing else can change the columns of that list. */
async function changeColumn(
  userId: string,
  id: string,
  change: (tx: Db, listId: string) => Promise<{ name: string } | { position: string } | undefined>,
): Promise<ServiceResult> {
  return getDb().transaction(async (tx) => {
    const listId = await lockColumnList(tx, userId, id);
    const changed = listId && (await change(tx, listId));
    return changed && (await updateColumn(tx, userId, id, changed)) ? { ok: true } : notFound;
  });
}

export async function renameColumn(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = renameSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, name } = parsed.data;
  return changeColumn(userId, id, async () => ({ name }));
}

/** Puts a column at another place among the columns of its list. */
export async function moveColumn(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, target } = parsed.data;
  return changeColumn(userId, id, async (tx, listId) => {
    const position = await findColumnPosition(tx, userId, listId, target, id);
    return position ? { position } : undefined;
  });
}
