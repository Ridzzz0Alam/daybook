import type { Db } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { deleteFolder } from "@/modules/lists/service/folders";
import { getColumnList } from "@/modules/lists/service/in-transaction";
import { deleteTag } from "@/modules/tags/service/tags";
import { deleteColumnOf } from "@/modules/tasks/service/in-transaction";
import { getSyncedNotes } from "@/modules/tasks/service/sync";
import { isOccurrenceAction, runOccurrenceAction } from "@/modules/tasks/service/sync-actions";
import { restoreMovedTask, setListTrashed, setTaskTrashed } from "@/modules/trash/service/in-transaction";
import { findMergedTags, insertNoteVersion, wasThere } from "../db/queries";
import { type Fields, mergeFields, notesToKeep } from "../domain/merge";
import type { ActionPushed, FieldsPushed, Pushed, SyncedEntity } from "../domain/protocol";
import { type Applied, type Moment, refuse } from "../domain/store";
import { STORES } from "./stores";

/*
 * What one change does, in the transaction of `push`, which holds the locks on all lists of the user.
 */

/** The change with the ids of tags that became another one replaced by that one. */
async function resolveTags(tx: Db, userId: string, change: Pushed): Promise<Pushed> {
  if ("action" in change) {
    const { id } = change.input;
    if (change.action !== "deleteTag" || typeof id !== "string") return change;
    return { ...change, input: { id: (await findMergedTags(tx, userId, [id])).get(id) ?? id } };
  }
  const { tags } = change.fields;
  const isTagged = typeof tags === "object" && tags !== null && !Array.isArray(tags);
  const ids = change.entity === "tag" ? [change.entityId] : isTagged ? Object.keys(tags) : [];
  const merged = ids.length > 0 ? await findMergedTags(tx, userId, ids) : new Map<string, string>();
  if (merged.size === 0) return change;
  if (change.entity === "tag") return { ...change, entityId: merged.get(change.entityId) ?? change.entityId };
  const resolved = Object.entries(tags as object).map(([id, isOn]) => [merged.get(id) ?? id, isOn]);
  return { ...change, fields: { ...change.fields, tags: Object.fromEntries(resolved) } };
}

export async function applyChange(tx: Db, userId: string, pushed: Pushed, moment: Moment): Promise<Applied> {
  const change = await resolveTags(tx, userId, pushed);
  return "action" in change ? applyAction(tx, userId, change, moment) : applyFields(tx, userId, change, moment);
}

/** Why something is not there: it was deleted for good, or never came. */
const missing = async (tx: Db, userId: string, entity: SyncedEntity, id: string) =>
  refuse((await wasThere(tx, userId, entity, id)) ? "gone" : "not_found");

async function applyFields(tx: Db, userId: string, change: FieldsPushed, moment: Moment): Promise<Applied> {
  const { entity, entityId: id } = change;
  const store = STORES[entity];
  const fields = store.parse(change.fields);
  const clocks = await store.lock(tx, userId, id);
  const merged = fields && mergeFields(entity, clocks ?? {}, { fields, hlc: moment.hlc });
  if (!merged) return refuse("invalid");
  if (!clocks) {
    const isComplete = store.required.every((field) => Object.hasOwn(merged.fields, field));
    if (!isComplete || (await wasThere(tx, userId, entity, id))) return missing(tx, userId, entity, id);
  }

  if (clocks && entity === "task" && typeof fields.notes === "string") {
    await keepNotes(tx, userId, id, { text: fields.notes, hlc: moment.hlc, basedOn: change.basedOn });
  }
  const rest = { ...moment, id, fields: merged.fields, tags: merged.tags, clocks: merged.clocks };
  const result = clocks ? await store.update(tx, userId, rest) : await store.create(tx, userId, rest);
  if (!result.ok && result.missing) return missing(tx, userId, result.missing.entity, result.missing.id);
  if (!result.ok || result.mergedInto) return result;
  await applyTrash(tx, userId, entity, id, merged.fields, moment);
  return result;
}

/** Keeps the notes that lose, if nobody has seen both. */
async function keepNotes(
  tx: Db,
  userId: string,
  taskId: string,
  change: { text: string; hlc: string; basedOn: string | null },
): Promise<void> {
  const current = await getSyncedNotes(tx, userId, taskId);
  const text = current ? notesToKeep(current, change) : null;
  if (!current || text === null) return;
  const hlc = text === current.text ? current.hlc : change.hlc;
  await insertNoteVersion(tx, userId, { id: uuidv7(), taskId, text, hlc });
}

async function applyTrash(
  tx: Db,
  userId: string,
  entity: SyncedEntity,
  id: string,
  fields: Fields,
  moment: Moment,
): Promise<void> {
  if (entity === "task" && fields.listId !== undefined) await restoreMovedTask(tx, userId, id, moment);
  if (typeof fields.trashed !== "boolean") return;
  if (entity === "task") await setTaskTrashed(tx, userId, id, fields.trashed, moment);
  if (entity === "list") await setListTrashed(tx, userId, id, fields.trashed, moment);
}

async function applyAction(tx: Db, userId: string, change: ActionPushed, moment: Moment): Promise<Applied> {
  const { action, input, id: changeId } = change;
  const id = String(input.id);
  if (isOccurrenceAction(action)) {
    const result = await runOccurrenceAction(tx, userId, { ...moment, action, input, changeId });
    return !result.ok && result.error === null ? missing(tx, userId, "task", id) : result;
  }
  const remove = DELETIONS.get(action);
  if (!remove) return refuse("invalid");
  const result = await remove.run(tx, userId, id, input);
  if (result !== "missing") return result;
  // Two devices can delete the same thing.
  const why = await missing(tx, userId, remove.entity, id);
  return why.error === "gone" ? { ok: true } : why;
}

type Deletion = {
  entity: SyncedEntity;
  run(tx: Db, userId: string, id: string, input: Fields): Promise<Applied | "missing">;
};

const fromService = (result: { ok: true } | { ok: false; error: "invalid" | "not_found" }): Applied | "missing" => {
  if (result.ok) return { ok: true };
  return result.error === "not_found" ? "missing" : refuse(result.error);
};

const removeFolder: Deletion = {
  entity: "folder",
  run: async (tx, userId, _id, input) => fromService(await deleteFolder(userId, input, { db: tx })),
};

const removeTag: Deletion = {
  entity: "tag",
  run: async (tx, userId, _id, input) => fromService(await deleteTag(userId, input, { db: tx })),
};

const removeColumn: Deletion = {
  entity: "column",
  async run(tx, userId, id) {
    const listId = await getColumnList(tx, userId, id);
    return listId && (await deleteColumnOf(tx, userId, listId, id)) ? { ok: true } : "missing";
  },
};

/** A map, because the name comes from the device and an object also has "toString". */
const DELETIONS = new Map([
  ["deleteFolder", removeFolder],
  ["deleteTag", removeTag],
  ["deleteColumn", removeColumn],
]);
