import type { Fields } from "@/modules/sync/domain/merge";
import type { Change } from "./device-db";

/** A new tag had the name of another one and became that one. What still waits then means the other one too. */
export function replaceTag(change: Change, id: string, by: string): Change {
  if (!("entity" in change)) return change.input.id === id ? { ...change, input: { ...change.input, id: by } } : change;
  if (change.entityId === id) return { ...change, entityId: by };
  const tags = change.fields.tags as Fields | undefined;
  if (!tags || !Object.hasOwn(tags, id)) return change;
  const { [id]: isOn, ...others } = tags;
  // The user did both to the same tag then. What the change says of the other one itself counts.
  return { ...change, fields: { ...change.fields, tags: { [by]: isOn, ...others } } };
}
