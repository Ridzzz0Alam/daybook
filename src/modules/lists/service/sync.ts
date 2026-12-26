import type { z } from "zod";
import type { Db } from "@/lib/db/client";
import type { Clocks, Fields } from "@/modules/sync/domain/merge";
import { refuse, refuseWithout, type SyncedRow, type SyncedStore } from "@/modules/sync/domain/store";
import { insertColumn } from "../db/column-queries";
import { findFolder, insertFolder, insertList } from "../db/queries";
import { findListState, lockClocks, readColumns, readFolders, readLists, updateSynced } from "../db/sync-queries";
import { columnFieldsSchema, folderFieldsSchema, listFieldsSchema, REQUIRED_FIELDS } from "../domain/synced";

/*
 * Folders, lists and columns for sync. Unlike the services for the screen, these also change what is in the trash, and take the
 * position from the device (ADR 0003).
 */

const parseWith = (schema: z.ZodType<Fields>) => (fields: Fields) => schema.safeParse(fields).data ?? null;

const byId = <Row extends { id: string; fieldClocks: Clocks }>(rows: Row[], fieldsOf: (row: Row) => Fields) =>
  new Map<string, SyncedRow>(rows.map((row) => [row.id, { fields: fieldsOf(row), clocks: row.fieldClocks }]));

export const folderStore: SyncedStore = {
  parse: parseWith(folderFieldsSchema),
  required: REQUIRED_FIELDS.folder,
  lock: (tx, userId, id) => lockClocks(tx, userId, "folder", id),
  async create(tx, userId, { id, fields, clocks }) {
    const { name = "", position = "" } = folderFieldsSchema.parse(fields);
    if (!(await insertFolder(tx, userId, { id, name, position }))) return refuse("not_found");
    await updateSynced(tx, userId, "folder", id, { fieldClocks: clocks });
    return { ok: true };
  },
  async update(tx, userId, { id, fields, clocks }) {
    await updateSynced(tx, userId, "folder", id, { ...folderFieldsSchema.parse(fields), fieldClocks: clocks });
    return { ok: true };
  },
  read: async (db, userId, ids) =>
    byId(await readFolders(db, userId, ids), ({ name, position }) => ({ name, position })),
};

/** A folder that is not there any more counts as none. */
async function findFolderId(tx: Db, userId: string, id: string | null | undefined): Promise<string | null | undefined> {
  return id && !(await findFolder(tx, userId, id)) ? null : id;
}

/** The trash is up to the caller: it also has to do with the tasks. */
export const listStore: SyncedStore = {
  parse: parseWith(listFieldsSchema),
  required: REQUIRED_FIELDS.list,
  lock: (tx, userId, id) => lockClocks(tx, userId, "list", id),
  async create(tx, userId, { id, fields, clocks }) {
    const { name = "", position = "", folderId = null, view } = listFieldsSchema.parse(fields);
    const folder = (await findFolderId(tx, userId, folderId)) ?? null;
    if (!(await insertList(tx, userId, { id, name, position, folderId: folder }))) return refuse("not_found");
    await updateSynced(tx, userId, "list", id, { view, fieldClocks: clocks });
    return { ok: true };
  },
  async update(tx, userId, { id, fields, clocks }) {
    const { trashed, ...change } = listFieldsSchema.parse(fields);
    const isMore = trashed !== undefined || change.name !== undefined || change.position !== undefined;
    // The Inbox keeps its name and its place.
    if (isMore && (await findListState(tx, userId, id))?.isInbox) return refuse("invalid");
    const folderId = await findFolderId(tx, userId, change.folderId);
    await updateSynced(tx, userId, "list", id, { ...change, folderId, fieldClocks: clocks });
    return { ok: true };
  },
  read: async (db, userId, ids) =>
    byId(await readLists(db, userId, ids), ({ name, folderId, position, view, isInbox, deletedAt, deletionId }) => ({
      name,
      folderId,
      position,
      view,
      isInbox,
      trashed: deletedAt !== null,
      deletedAt,
      trashedWith: deletionId,
    })),
};

export const columnStore: SyncedStore = {
  parse: parseWith(columnFieldsSchema),
  required: REQUIRED_FIELDS.column,
  lock: (tx, userId, id) => lockClocks(tx, userId, "column", id),
  async create(tx, userId, { id, fields, clocks }) {
    const { name = "", position = "", listId = "" } = columnFieldsSchema.parse(fields);
    if (!(await findListState(tx, userId, listId))) return refuseWithout("list", listId);
    if (!(await insertColumn(tx, userId, { id, listId, name, position }))) return refuse("not_found");
    await updateSynced(tx, userId, "column", id, { fieldClocks: clocks });
    return { ok: true };
  },
  async update(tx, userId, { id, fields, clocks }) {
    // A column never goes to another list.
    const { name, position } = columnFieldsSchema.parse(fields);
    await updateSynced(tx, userId, "column", id, { name, position, fieldClocks: clocks });
    return { ok: true };
  },
  read: async (db, userId, ids) =>
    byId(await readColumns(db, userId, ids), ({ name, listId, position }) => ({ name, listId, position })),
};
