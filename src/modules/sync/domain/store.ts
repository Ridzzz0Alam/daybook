import type { Db } from "@/lib/db/client";
import type { Hlc } from "./hlc";
import type { Clocks, Fields, Merged } from "./merge";
import type { SyncedEntity } from "./protocol";

/** Why a change is not possible (`contracts/sync-protocol.md`). `null` stands for "not there": push finds out if it ever was. */
export type RefusalCode = "invalid" | "not_found" | "gone" | "out_of_date" | "taken";

/** `missing`: what is not there is not the thing itself, but this one that it needs. */
export type Refused = { ok: false; error: RefusalCode | null; missing?: { entity: SyncedEntity; id: string } };

export const refuse = (error: RefusalCode | null): Refused => ({ ok: false, error });

export const refuseWithout = (entity: SyncedEntity, id: string): Refused => ({ ok: false, error: null, missing: { entity, id } });

/** When something was done: its clock, and the same as a time. */
export type Moment = { hlc: Hlc; at: Date };

/** What is left of a change of fields after merging. `clocks` are all clocks of the row, the new ones included. */
export type FieldChange = Moment & Pick<Merged, "fields" | "tags" | "clocks"> & { id: string };

/** `mergedInto`: a new tag had the name of this one. */
export type Applied = { ok: true; mergedInto?: string } | Refused;

/** A row as a device gets it. */
export type SyncedRow = { fields: Fields; clocks: Clocks };

/** What a module does for sync with one kind of thing. The caller holds the locks on all lists of the user. */
export type SyncedStore = {
  /** The checked values, or `null` if one is wrong. Which fields there are, and which belong together, is up to `mergeFields`. */
  parse(fields: Fields): Fields | null;
  /** The fields without which it cannot be created. */
  required: readonly string[];
  /** Locks the row, and gives its clocks. */
  lock(tx: Db, userId: string, id: string): Promise<Clocks | undefined>;
  create(tx: Db, userId: string, change: FieldChange): Promise<Applied>;
  update(tx: Db, userId: string, change: FieldChange): Promise<Applied>;
  /** By id. Those that are not there are left out. */
  read(db: Db, userId: string, ids: string[]): Promise<Map<string, SyncedRow>>;
};
