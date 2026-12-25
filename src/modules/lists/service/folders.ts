import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { moveTargetSchema } from "@/lib/db/ordering";
import type { ServiceContext } from "@/lib/service-context";
import { invalidInput, notFound, type ServiceResult } from "@/lib/service-result";
import {
  deleteFolderRow,
  emptyFolder,
  findFolder,
  findFolderPosition,
  insertFolder,
  lockListOrder,
  updateFolder,
} from "../db/queries";
import { type Folder, nameSchema } from "../domain/lists";

const createSchema = z.object({ id: z.uuidv7(), name: nameSchema });
const renameSchema = createSchema;
const moveSchema = z.object({ id: z.uuidv7(), target: moveTargetSchema });
const deleteSchema = z.object({ id: z.uuidv7() });

/** Adds a folder after the others. The id comes from the client, so sending the same request twice adds one folder. */
export async function createFolder(userId: string, input: unknown): Promise<ServiceResult<{ folder: Folder }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, name } = parsed.data;

  return getDb().transaction(async (tx) => {
    await lockListOrder(tx, userId);
    const position = await findFolderPosition(tx, userId, { place: "end" });
    if (!position) return notFound;
    const folder = (await insertFolder(tx, userId, { id, name, position })) ?? (await findFolder(tx, userId, id));
    return folder ? { ok: true, folder } : notFound;
  });
}

export async function renameFolder(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = renameSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, name } = parsed.data;
  return (await updateFolder(getDb(), userId, id, { name })) ? { ok: true } : notFound;
}

export async function moveFolder(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, target } = parsed.data;

  return getDb().transaction(async (tx) => {
    await lockListOrder(tx, userId);
    const position = await findFolderPosition(tx, userId, target, id);
    if (!position) return notFound;
    return (await updateFolder(tx, userId, id, { position })) ? { ok: true } : notFound;
  });
}

/** Deletes a folder and keeps its lists, outside any folder and in the same order. */
export async function deleteFolder(
  userId: string,
  input: unknown,
  { db = getDb() }: ServiceContext = {},
): Promise<ServiceResult> {
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id } = parsed.data;

  return db.transaction(async (tx) => {
    // Without the lock, a list could move into the folder between these two steps.
    await lockListOrder(tx, userId);
    await emptyFolder(tx, userId, id);
    return (await deleteFolderRow(tx, userId, id)) ? { ok: true } : notFound;
  });
}
