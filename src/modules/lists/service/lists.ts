import { z } from "zod";
import { getDb } from "@/lib/db/client";
import { moveTargetSchema } from "@/lib/db/ordering";
import { invalidInput, notFound, type ServiceResult } from "@/lib/service-result";
import { findColumns } from "../db/column-queries";
import {
  findFolder,
  findFolders,
  findList,
  findListPosition,
  findLists,
  insertInbox,
  insertList,
  lockListOrder,
  updateList,
  updateListView,
} from "../db/queries";
import { type List, type ListOverview, nameSchema } from "../domain/lists";

const createSchema = z.object({ id: z.uuidv7(), name: nameSchema, folderId: z.uuidv7().nullable() });
const renameSchema = z.object({ id: z.uuidv7(), name: nameSchema });
const moveSchema = z.object({ id: z.uuidv7(), folderId: z.uuidv7().nullable(), target: moveTargetSchema });
const viewSchema = z.object({ id: z.uuidv7(), view: z.enum(["list", "board"]) });

/** The user's folders, lists and board columns in order. Creates the Inbox the first time. */
export async function getListOverview(userId: string): Promise<ListOverview> {
  const db = getDb();
  const [folders, columns, found] = await Promise.all([
    findFolders(db, userId),
    findColumns(db, userId),
    findLists(db, userId),
  ]);
  let all = found;
  if (!all.some((list) => list.isInbox)) {
    await insertInbox(db, userId);
    all = await findLists(db, userId);
  }
  const inbox = all.find((list) => list.isInbox);
  if (!inbox) throw new Error("The Inbox is missing right after creating it");
  return { inbox, folders, lists: all.filter((list) => !list.isInbox), columns };
}

/** Adds a list after the others. The id comes from the client, so sending the same request twice adds one list. */
export async function createList(userId: string, input: unknown): Promise<ServiceResult<{ list: List }>> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, name, folderId } = parsed.data;

  return getDb().transaction(async (tx) => {
    await lockListOrder(tx, userId);
    if (folderId && !(await findFolder(tx, userId, folderId))) return notFound;
    const position = await findListPosition(tx, userId, { place: "end" });
    if (!position) return notFound;
    const list = (await insertList(tx, userId, { id, name, folderId, position })) ?? (await findList(tx, userId, id));
    return list ? { ok: true, list } : notFound;
  });
}

/** The Inbox cannot be renamed or moved: these answer `not_found` for it. */
export async function renameList(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = renameSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, name } = parsed.data;
  return (await updateList(getDb(), userId, id, { name })) ? { ok: true } : notFound;
}

/** Remembers whether a list, or the Inbox, shows as a list or as a board. */
export async function setListView(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = viewSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, view } = parsed.data;
  return (await updateListView(getDb(), userId, id, view)) ? { ok: true } : notFound;
}

/** Puts a list in a folder, or in none, and at a place in the order. */
export async function moveList(userId: string, input: unknown): Promise<ServiceResult> {
  const parsed = moveSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);
  const { id, folderId, target } = parsed.data;

  return getDb().transaction(async (tx) => {
    await lockListOrder(tx, userId);
    if (folderId && !(await findFolder(tx, userId, folderId))) return notFound;
    const position = await findListPosition(tx, userId, target, id);
    if (!position) return notFound;
    return (await updateList(tx, userId, id, { folderId, position })) ? { ok: true } : notFound;
  });
}
