import { z } from "zod";
import { columnStore, folderStore, listStore } from "@/modules/lists/service/sync";
import { tagStore } from "@/modules/tags/service/sync";
import { taskStore } from "@/modules/tasks/service/sync";
import { lockNoteVersion, readNoteVersions, updateNoteVersion } from "../db/queries";
import type { SyncedEntity } from "../domain/protocol";
import { refuse, type SyncedStore } from "../domain/store";

const versionSchema = z.strictObject({ dismissed: z.boolean() }).partial();

/** Earlier versions of notes. Only push makes them. */
const noteVersionStore: SyncedStore = {
  parse: (fields) => versionSchema.safeParse(fields).data ?? null,
  required: [],
  lock: lockNoteVersion,
  create: async () => refuse("not_found"),
  async update(tx, userId, { id, fields, clocks }) {
    await updateNoteVersion(tx, userId, id, { ...versionSchema.parse(fields), fieldClocks: clocks });
    return { ok: true };
  },
  read: async (db, userId, ids) =>
    new Map(
      (await readNoteVersions(db, userId, ids)).map(({ id, taskId, text, hlc, dismissed, createdAt, fieldClocks }) => [
        id,
        { fields: { taskId, text, hlc, dismissed, createdAt }, clocks: fieldClocks },
      ]),
    ),
};

export const STORES: Record<SyncedEntity, SyncedStore> = {
  folder: folderStore,
  list: listStore,
  column: columnStore,
  tag: tagStore,
  task: taskStore,
  noteVersion: noteVersionStore,
};
