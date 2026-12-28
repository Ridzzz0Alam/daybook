import { ENTITIES } from "@/modules/sync/domain/protocol";
import type { NewChange, Row } from "./device-db";
import { keyOf } from "./device-store";

const textIn = (fields: Row["fields"] | undefined): string | undefined => {
  const name = fields?.title ?? fields?.name;
  return typeof name === "string" && name.trim() ? name.trim() : undefined;
};

/** The name of what a change is about, as the user saw it when they made the change. For something new, that is the name it gets. */
export function nameOf(change: NewChange, shown: ReadonlyMap<string, Row>): string | undefined {
  const fieldsOf = (entity: Row["entity"], id: unknown) => shown.get(keyOf({ entity, id: String(id) }))?.fields;
  if (!("entity" in change)) {
    // "deleteFolder" and the like. All others are about a task.
    const deleted = ENTITIES.find((entity) => change.action.toLowerCase() === `delete${entity}`);
    return textIn(fieldsOf(deleted ?? "task", change.input.id));
  }
  const fields = fieldsOf(change.entity, change.entityId);
  // An earlier version of notes has no name of its own.
  if (change.entity === "noteVersion") return textIn(fieldsOf("task", fields?.taskId));
  return textIn(fields) ?? textIn(change.fields);
}
