import { uuidv7 } from "@/lib/ids/uuidv7";
import { type Hlc, laterHlc } from "@/modules/sync/domain/hlc";
import type { RefusalCode } from "@/modules/sync/domain/store";
import type { Undos } from "./predict/undo";
import { correct, latestOf, renewClocks, tick } from "./clock";
import { blockOf, BLOCKS, type Change, type DeviceDb, type DeviceState, type NewChange, openDeviceDb, type Problem, type Row, STORES, type Waiting } from "./device-db";
import { replaceTag } from "./replace-tag";
import type { PulledRow, PushResult } from "./server";

export type Contents = {
  state: DeviceState;
  /** The blocks that are newer than what the reader had. */
  blocks: Map<number, Row[]>;
  waiting: Waiting[];
  problems: Problem[];
};

/** A tab is signing out, so nothing new may be written. */
export class BlockedError extends Error {}

/** The time that an answer brought, and when it came by the clock of the device. */
export type Times = { serverTime: number; now: number };

export const keyOf = (row: { entity: string; id: string }) => `${row.entity} ${row.id}`;

export function takeOver(rows: Map<string, Row>, pulled: PulledRow[]): void {
  for (const row of pulled) {
    if ("gone" in row) rows.delete(keyOf(row));
    else rows.set(keyOf(row), row);
  }
}

/**
 * The database on the device. Each method is one transaction, so a tab that closes in the middle leaves nothing half done, and tabs that
 * write at the same time wait for each other.
 */
export class DeviceStore {
  private constructor(
    private readonly db: DeviceDb,
    private readonly now: () => number,
  ) {}

  static async open(userId: string, { now = Date.now, onClosed = () => {} }: { now?: () => number; onClosed?: () => void } = {}): Promise<DeviceStore> {
    const db = await openDeviceDb(userId, onClosed);
    const tx = db.transaction("state", "readwrite");
    if (!(await tx.store.get("state"))) {
      const revisions = Array<number>(BLOCKS).fill(0);
      await tx.store.put({ deviceId: uuidv7(), cursor: null, latestHlc: null, latestReceived: null, isClockWrong: false, offset: 0, syncedAt: null, revisions }, "state");
    }
    await tx.done;
    return new DeviceStore(db, now);
  }

  close(): void {
    this.db.close();
  }

  /** What is there, all from the same moment. `known` are the revisions of the blocks that the reader has already. */
  async read(known: number[] = []): Promise<Contents> {
    const tx = this.db.transaction(STORES);
    const state = await stateIn(tx.objectStore("state"));
    const newer = state.revisions.flatMap((revision, block) => (revision === (known[block] ?? 0) ? [] : [block]));
    const [blocks, waiting, problems] = await Promise.all([
      Promise.all(newer.map(async (block) => [block, (await tx.objectStore("blocks").get(block)) ?? []] as const)),
      tx.objectStore("outbox").getAll(),
      tx.objectStore("problems").getAll(),
    ]);
    await tx.done;
    return { state, blocks: new Map(blocks), waiting, problems };
  }

  /**
   * Keeps changes until the server has them. `strict`: they are on the disk when this ends, also if the power fails. `undos` is what `predict` gave
   * so far, `names` what each change is about.
   */
  async add(changes: NewChange[], undos: Undos = new Map(), names: (string | undefined)[] = []): Promise<Change[]> {
    const tx = this.db.transaction(["state", "outbox"], "readwrite", { durability: "strict" });
    let state = await stateIn(tx.objectStore("state"));
    if (state.isBlocked) {
      await tx.done;
      throw new BlockedError("Daybook is signing out");
    }
    const added: Change[] = [];
    for (const [index, change] of changes.entries()) {
      const next = tick(state, this.now());
      state = next;
      const made = { id: uuidv7(), hlc: next.latestHlc, ...change };
      added.push(made);
      const undo = "action" in change && change.action === "undo" ? undos.get(String(change.input.id)) : null;
      const isMeant = undo && "action" in change && undo.changeId === change.input.changeId;
      await tx.objectStore("outbox").add({ change: made, answered: false, ...(isMeant && { undo }), ...(names[index] && { about: names[index] }) });
    }
    await tx.objectStore("state").put(state, "state");
    await tx.done;
    return added;
  }

  /** The first changes that the server has not answered, in the order in which they were made. None may be sent while their clocks are wrong. */
  async nextBatch(most: number): Promise<{ deviceId: string; changes: Change[]; isClockWrong: boolean }> {
    const tx = this.db.transaction(["state", "outbox"]);
    const { deviceId, isClockWrong } = await stateIn(tx.objectStore("state"));
    const waiting = await tx.objectStore("outbox").getAll();
    await tx.done;
    return { deviceId, isClockWrong, changes: waiting.flatMap(({ change, answered }) => (answered ? [] : [change])).slice(0, most) };
  }

  /** Notes what the server said to each change. Gives how many of the answers were for changes that still waited. */
  async saveAnswers(results: PushResult[], times?: Times): Promise<number> {
    const answers = new Map(results.map((result) => [result.id, result]));
    const tx = this.db.transaction(["state", "outbox", "problems"], "readwrite");
    const outbox = tx.objectStore("outbox");
    const entries = new Map<number, Waiting>();
    for (let cursor = await outbox.openCursor(); cursor; cursor = await cursor.continue()) entries.set(cursor.key, cursor.value);

    const set = (key: number, entry: Waiting) => {
      entries.set(key, entry);
      return outbox.put(entry, key);
    };
    let count = 0;
    // Not a copy of the entries: an earlier answer may have changed a later one.
    for (const [key, entry] of entries) {
      const { change, answered } = entry;
      const answer = answered ? undefined : answers.get(change.id);
      if (!answer) continue;
      count++;
      if (answer.status === "rejected") {
        entries.delete(key);
        await outbox.delete(key);
        await tx.objectStore("problems").put({ change, code: answer.code, at: this.now(), ...(entry.about && { about: entry.about }) }, change.id);
      } else await set(key, { ...entry, answered: true });
      if (answer.status === "merged" && "entity" in change) {
        for (const [other, later] of entries) {
          const replaced = replaceTag(later.change, change.entityId, answer.mergedInto);
          if (!later.answered && replaced !== later.change) await set(other, { ...later, change: replaced });
        }
      }
    }

    if (times) await tx.objectStore("state").put(correct(await stateIn(tx.objectStore("state")), times.serverTime, times.now), "state");
    await tx.done;
    return count;
  }

  /** Takes a change out that the server cannot even read, so that it does not hold up those after it. */
  refuse = (id: string, code: RefusalCode) => this.saveAnswers([{ id, status: "rejected", code }]);

  /** How many changes the server has not answered. */
  async countUnsent(): Promise<number> {
    return (await this.db.getAll("outbox")).filter(({ answered }) => !answered).length;
  }

  async setBlocked(isBlocked: boolean): Promise<void> {
    const tx = this.db.transaction("state", "readwrite");
    await tx.store.put({ ...(await stateIn(tx.store)), isBlocked }, "state");
    await tx.done;
  }

  dismissProblem = (changeId: string): Promise<void> => this.db.delete("problems", changeId);

  async cursor(): Promise<string | null> {
    return (await stateIn(this.db.transaction("state").store)).cursor;
  }

  async answeredIds(): Promise<Set<string>> {
    return new Set((await this.db.getAll("outbox")).flatMap(({ change, answered }) => (answered ? [change.id] : [])));
  }

  /**
   * Stores rows together with the cursor that came with them. `from` is the cursor that was asked with: if the copy has another one by now,
   * another tab was faster, and nothing is stored (`false`). `everything`: the rows replace all that is there.
   * `shown`: the changes that the copy has with these rows, so they are not waiting any more.
   */
  async savePulled(
    from: string | null,
    pulled: { rows: PulledRow[]; cursor: string; everything: boolean; shown: Set<string> | null },
    times: Times,
  ): Promise<boolean> {
    const tx = this.db.transaction(["state", "blocks", "outbox"], "readwrite");
    const before = await stateIn(tx.objectStore("state"));
    if (before.cursor !== from) {
      await tx.done;
      return false;
    }
    const byBlock = Map.groupBy(pulled.rows, (row) => blockOf(row.id));
    const touched = pulled.everything ? before.revisions.map((_, block) => block) : [...byBlock.keys()];
    await Promise.all(
      touched.map(async (block) => {
        const old = pulled.everything ? [] : ((await tx.objectStore("blocks").get(block)) ?? []);
        const rows = new Map(old.map((row) => [keyOf(row), row]));
        takeOver(rows, byBlock.get(block) ?? []);
        await tx.objectStore("blocks").put([...rows.values()], block);
      }),
    );

    const outbox = tx.objectStore("outbox");
    const open: [number, Waiting][] = [];
    for (let cursor = await outbox.openCursor(); cursor; cursor = await cursor.continue()) {
      if (cursor.value.answered && pulled.shown?.has(cursor.value.change.id)) await cursor.delete();
      else if (!cursor.value.answered) open.push([cursor.key, cursor.value]);
    }

    const received = pulled.rows.filter((row): row is Row => !("gone" in row));
    const latestReceived: Hlc | null = latestOf(received, before.latestReceived);
    const latestHlc = laterHlc(before.latestHlc, latestReceived);
    const revisions = before.revisions.map((revision, block) => (touched.includes(block) ? revision + 1 : revision));
    const syncedAt = pulled.shown ? times.now : before.syncedAt;
    const corrected = correct({ ...before, cursor: pulled.cursor, latestHlc, latestReceived, revisions, syncedAt }, times.serverTime, times.now);
    // Before the last page, there may be later clocks to come.
    const renewed = corrected.isClockWrong && pulled.shown ? renewClocks(corrected, open.map(([, { change }]) => change), times.now) : null;
    for (const [index, change] of (renewed?.changes ?? []).entries()) {
      const [key, entry] = open[index]!;
      await outbox.put({ ...entry, change }, key);
    }
    await tx.objectStore("state").put(renewed?.state ?? corrected, "state");
    await tx.done;
    return true;
  }
}

async function stateIn(store: { get(key: "state"): Promise<DeviceState | undefined> }): Promise<DeviceState> {
  const state = await store.get("state");
  if (!state) throw new Error("The database on this device has no state");
  return state;
}
