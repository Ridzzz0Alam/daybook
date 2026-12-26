import type { Row } from "../device-db";
import type { Device } from "../device";
import { keyOf } from "../device-store";
import { type Placed, placeAmong } from "../predict/position";
import type { TaskFields } from "../predict/task-fields";
import type { MoveTarget } from "@/lib/db/ordering";

/** What the actions on the device need to know about what the user sees. */
export class Copy {
  constructor(readonly device: Device) {}

  get rows(): ReadonlyMap<string, Row> {
    return this.device.getView().shown;
  }

  /** Something that is there and not in the trash. */
  find(entity: Row["entity"], id: string): Row | undefined {
    const row = this.rows.get(keyOf({ entity, id }));
    return row?.fields.trashed === true ? undefined : row;
  }

  task(id: string): TaskFields | undefined {
    return this.find("task", id)?.fields as TaskFields | undefined;
  }

  all(entity: Row["entity"]): Row[] {
    return [...this.rows.values()].filter((row) => row.entity === entity);
  }

  /** The key for a place in the order of all rows that `belongs` takes. Those in the trash count, as on the server. */
  place(entity: Row["entity"], belongs: (fields: Row["fields"]) => boolean, target: MoveTarget, movingId?: string): string | undefined {
    const others = this.all(entity).flatMap(({ id, fields }): Placed[] =>
      id !== movingId && belongs(fields) ? [{ id, position: String(fields.position), isTrashed: fields.trashed === true }] : [],
    );
    return placeAmong(others, target);
  }

  /** Changes fields. False if the server would refuse it. */
  async change(entity: Row["entity"], entityId: string, fields: Row["fields"], basedOn: string | null = null): Promise<boolean> {
    return (await this.device.propose({ entity, entityId, fields, basedOn })) !== null;
  }

  /** Runs an action, and gives the id of the change, or nothing if the server would refuse it. */
  async act(action: string, input: Record<string, unknown>): Promise<string | undefined> {
    return (await this.device.propose({ action, input }))?.[0]?.id;
  }
}
