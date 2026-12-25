import { expect } from "vitest";
import type { Fields } from "@/modules/sync/domain/merge";
import type { PushResult } from "@/modules/sync/service/push";
import type { Change, Copy } from "./sync-device";

// What must be true of the data after the devices of the simulator are done.

/** What must be true of every copy, whatever happened. */
export function checkWhole(copy: Copy): void {
  const get = (entity: string, id: unknown) => copy.get(`${entity} ${String(id)}`)?.fields;
  for (const [key, { fields }] of copy) {
    if (key.startsWith("list ") && fields.folderId) expect(get("folder", fields.folderId)).toBeDefined();
    if (!key.startsWith("task ")) continue;
    const list = get("list", fields.listId);
    expect(list).toBeDefined();
    if (!fields.trashed) expect(list?.trashed).toBe(false);
    if (fields.columnId) expect(get("column", fields.columnId)?.listId).toBe(fields.listId);
    for (const tagId of Object.keys(fields.tags as object)) expect(get("tag", tagId)).toBeDefined();
    if (fields.parentId) {
      const parent = get("task", fields.parentId);
      expect(parent).toMatchObject({ listId: fields.listId, parentId: null });
      if (!fields.trashed) expect(parent?.trashed).toBe(false);
    }
    if (fields.repeat) expect(fields).toMatchObject({ completed: false, parentId: null });
  }
}

/** What has the clock of a change also has its value. Otherwise the change was lost, and an earlier one could not bring it back. */
export function checkValues(copy: Copy, changes: Change[]): number {
  let count = 0;
  for (const { hlc, entity, entityId, fields } of changes) {
    const row = copy.get(`${String(entity)} ${String(entityId)}`);
    if (!row || !fields) continue;
    for (const name of ["title", "name", "priority", "completed", "trashed"]) {
      if (row.clocks[name] !== hlc || !Object.hasOwn(fields, name)) continue;
      // Restored, and then in a list or a task that went to the trash: it goes along, whatever its own clock says.
      if (name === "trashed" && (fields as Fields).trashed === false && row.fields.trashedWith !== entityId) continue;
      // Occurrences count in the order of arrival: the last one was completed after this change arrived.
      if (name === "completed" && row.fields.completed && row.fields.occurrenceDate) continue;
      expect({ entity, name, value: row.fields[name] }).toEqual({ entity, name, value: (fields as Record<string, unknown>)[name] });
      count++;
    }
  }
  return count;
}

/**
 * The title and the tags that the latest accepted change gave each task. Nothing but such a change may change them. A task that was
 * deleted for good must have stayed away, and all others must be there.
 */
export function checkLatest(copy: Copy, changes: Change[], answers: Map<string, PushResult>, gone: Set<string>): void {
  const latest = new Map<string, { hlc: string; value: unknown }>();
  const note = (key: string, hlc: string, value: unknown) => {
    if ((latest.get(key)?.hlc ?? "") < hlc) latest.set(key, { hlc, value });
  };
  const became = new Map<string, string>();
  for (const change of changes) {
    const answer = answers.get(change.id);
    if (answer?.status === "merged") became.set(String(change.entityId), answer.mergedInto);
  }
  for (const { id, hlc, entity, entityId, fields } of changes) {
    if (entity !== "task" || answers.get(id)?.status !== "done") continue;
    const { title, tags = {} } = fields as { title?: string; tags?: Record<string, boolean> };
    if (title !== undefined) note(`${String(entityId)} title`, hlc, title);
    for (const [tag, isOn] of Object.entries(tags)) note(`${String(entityId)} ${became.get(tag) ?? tag}`, hlc, isOn);
  }
  expect(latest.size).toBeGreaterThan(0);
  for (const [key, { value }] of latest) {
    const [id = "", what = ""] = key.split(" ");
    const fields = copy.get(`task ${id}`)?.fields;
    if (gone.has(id)) expect(fields).toBeUndefined();
    else if (what === "title") expect(fields?.title).toBe(value);
    else if (copy.has(`tag ${what}`)) expect(Object.hasOwn(fields?.tags as object, what)).toBe(value);
  }
}
