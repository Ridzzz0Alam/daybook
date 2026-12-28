import { type DBSchema, type IDBPDatabase, openDB } from "idb";
import type { Clocks, Fields } from "@/modules/sync/domain/merge";
import type { ActionPushed, FieldsPushed, SyncedEntity } from "@/modules/sync/domain/protocol";
import type { RefusalCode } from "@/modules/sync/domain/store";
import type { Undo } from "./predict/undo";

/** Something as the server confirmed it. */
export type Row = { entity: SyncedEntity; id: string; fields: Fields; clocks: Clocks };

/** What the user did, before it has an id and a clock. A change of notes says in `basedOn` which ones the user had. */
export type NewChange = Omit<FieldsPushed, "id" | "hlc"> | Omit<ActionPushed, "id" | "hlc">;

export type Change = FieldsPushed | ActionPushed;

/**
 * A change that is only on this device, or that the server has but the copy does not show yet (`answered`). For an "Undo", `undo` is what it puts
 * back: the change that it is about may be long gone from here. `about` is the name of what it changes, from when it was made: a pull may take that
 * away before the answer comes.
 */
export type Waiting = { change: Change; answered: boolean; undo?: Undo; about?: string };

/** A change that the server refused, until the user has seen it. */
export type Problem = { change: Change; code: RefusalCode; at: number; about?: string };

/**
 * Rows are stored in blocks, because reading 10,000 of them one by one takes ten times as long (ADR 0017). The end of its id says in which
 * block a row is, so no tab has to remember it.
 */
export const BLOCKS = 64;

export const blockOf = (id: string): number => parseInt(id.slice(-2), 16) % BLOCKS;

export type DeviceState = {
  deviceId: string;
  /** `null` until everything was downloaded once. */
  cursor: string | null;
  /** The latest clock that this device has made or received. */
  latestHlc: string | null;
  /** The latest that came from the server. What the user can see is not later than this, whatever the clock of the device says. */
  latestReceived: string | null;
  /** The latest clock was made with a wrong time. Nothing is sent until the next pull has put that right. */
  isClockWrong: boolean;
  /** What to add to the time of this device, in milliseconds, if its clock is wrong. */
  offset: number;
  /** When the copy last had everything, by the clock of this device. */
  syncedAt: number | null;
  /** Counts the changes of each block, so that another tab knows which ones to read again. */
  revisions: number[];
  /** Nothing new may be written. It only counts while a tab holds the lock for signing out (`Device.block`). */
  isBlocked?: boolean;
};

interface DeviceSchema extends DBSchema {
  state: { key: "state"; value: DeviceState };
  blocks: { key: number; value: Row[] };
  /** The key is the order in which the changes were made. */
  outbox: { key: number; value: Waiting };
  problems: { key: string; value: Problem };
}

export type DeviceDb = IDBPDatabase<DeviceSchema>;

export const STORES = ["state", "blocks", "outbox", "problems"] as const;

/** Every user has a database of their own, so nobody sees what is waiting for somebody else. */
export const databaseName = (userId: string) => `daybook-${userId}`;

/** `onClosed`: a newer version of Daybook needs the database, or the browser took it away. This page then cannot go on. */
export function openDeviceDb(userId: string, onClosed: () => void): Promise<DeviceDb> {
  return openDB<DeviceSchema>(databaseName(userId), 1, {
    upgrade(db) {
      db.createObjectStore("state");
      db.createObjectStore("blocks");
      db.createObjectStore("outbox", { autoIncrement: true });
      db.createObjectStore("problems");
    },
    blocking(_current, _blocked, event) {
      (event.target as IDBDatabase).close();
      onClosed();
    },
    terminated: onClosed,
  });
}
