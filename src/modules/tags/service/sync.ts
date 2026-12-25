import { z } from "zod";
import { refuse, type SyncedStore } from "@/modules/sync/domain/store";
import { insertTag, updateTagName } from "../db/queries";
import { findTagIdByName, lockTagClocks, readTags, saveTagClocks } from "../db/sync-queries";
import { tagNameSchema } from "../domain/tags";

const tagSchema = z.strictObject({ name: tagNameSchema }).partial();

/** Tags for sync. A new one with the name of another becomes that one. */
export const tagStore: SyncedStore = {
  parse: (fields) => tagSchema.safeParse(fields).data ?? null,
  required: ["name"],
  lock: lockTagClocks,
  async create(tx, userId, { id, fields, clocks }) {
    const { name = "" } = tagSchema.parse(fields);
    if (await insertTag(tx, userId, { id, name })) {
      await saveTagClocks(tx, userId, id, clocks);
      return { ok: true };
    }
    const mergedInto = await findTagIdByName(tx, userId, name);
    return mergedInto ? { ok: true, mergedInto } : refuse("not_found");
  },
  async update(tx, userId, { id, fields, clocks }) {
    const { name } = tagSchema.parse(fields);
    const taken = name === undefined ? undefined : await findTagIdByName(tx, userId, name);
    if (taken && taken !== id) return refuse("taken");
    if (name !== undefined) await updateTagName(tx, userId, { id, name });
    await saveTagClocks(tx, userId, id, clocks);
    return { ok: true };
  },
  read: async (db, userId, ids) =>
    new Map((await readTags(db, userId, ids)).map(({ id, name, fieldClocks }) => [id, { fields: { name }, clocks: fieldClocks }])),
};
