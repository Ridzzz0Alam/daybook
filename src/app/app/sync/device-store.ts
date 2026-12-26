import { uuidv7 } from "@/lib/ids/uuidv7";
import type { Hlc } from "@/modules/sync/domain/hlc";
import type { RefusalCode } from "@/modules/sync/domain/store";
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
      await tx.store.put({ deviceId: uuidv7(), cursor: null, latestHlc: null, offset: 0, syncedAt: null, revisions }, "state");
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

  /** Keeps changes until the server has them. `strict`: they are on the disk when this ends, also if the power fails. */
  async add(changes: NewChange[]): Promise<Change[]> {
    const tx = this.db.transaction(["state", "outbox"], "readwrite", { durability: "strict" });
    let state = await stateIn(tx.objectStore("state"));
    const added: Change[] = [];
    for (const change of changes) {
      const next = tick(state, this.now());
      state = next;
      const made = { id: uuidv7(), hlc: next.latestHlc, ...change };
      added.push(made);
      await tx.objectStore("outbox").add({ change: made, answered: false });
    }
    await tx.objectStore("state").put(state, "state");
    await tx.done;
    return added;
  }

  /** The first changes that the server has not answered, in the order in which they were made. */
  async nextBatch(most: number): Promise<{ deviceId: string; changes: Change[] }> {
    const tx = this.db.transaction(["state", "outbox"]);
    const { deviceId } = await stateIn(tx.objectStore("state"));
    const waiting = await tx.objectStore("outbox").getAll();
    await tx.done;
    return { deviceId, changes: waiting.flatMap(({ change, answered }) => (answered ? [] : [change])).slice(0, most) };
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
    for (const [key, { change, answered }] of entries) {
      const answer = answered ? undefined : answers.get(change.id);
      if (!answer) continue;
      count++;
      if (answer.status === "rejected") {
        entries.delete(key);
        await outbox.delete(key);
        await tx.objectStore("problems").put({ change, code: answer.code, at: this.now() }, change.id);
      } else await set(key, { change, answered: true });
      if (answer.status === "merged" && "entity" in change) {
        for (const [other, entry] of entries) {
          const replaced = replaceTag(entry.change, change.entityId, answer.mergedInto);
          if (!entry.answered && replaced !== entry.change) await set(other, { ...entry, change: replaced });
        }
      }
    }

    if (times) {
      const { state, isWrong } = correct(await stateIn(tx.objectStore("state")), times.serverTime, times.now);
      const open = [...entries].filter(([, entry]) => !entry.answered);
      const renewed = isWrong ? renewClocks(state, open.map(([, entry]) => entry.change), times.now) : null;
      for (const [index, change] of (renewed?.changes ?? []).entries()) await set(open[index]![0], { change, answered: false });
      await tx.objectStore("state").put(renewed?.state ?? state, "state");
    }
    await tx.done;
    return count;
  }

  /** Takes a change out that the server cannot even read, so that it does not hold up those after it. */
  refuse = (id: string, code: RefusalCode) => this.saveAnswers([{ id, status: "rejected", code }]);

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
    const open: [number, Change][] = [];
    for (let cursor = await outbox.openCursor(); cursor; cursor = await cursor.continue()) {
      if (cursor.value.answered && pulled.shown?.has(cursor.value.change.id)) await cursor.delete();
      else if (!cursor.value.answered) open.push([cursor.key, cursor.value.change]);
    }

    const received = pulled.rows.filter((row): row is Row => !("gone" in row));
    const latestHlc: Hlc | null = latestOf(received, before.latestHlc);
    const revisions = before.revisions.map((revision, block) => (touched.includes(block) ? revision + 1 : revision));
    const syncedAt = pulled.shown ? times.now : before.syncedAt;
    const corrected = correct({ ...before, cursor: pulled.cursor, latestHlc, revisions, syncedAt }, times.serverTime, times.now);
    const renewed = corrected.isWrong ? renewClocks(corrected.state, open.map(([, change]) => change), times.now) : null;
    for (const [index, change] of (renewed?.changes ?? []).entries()) await outbox.put({ change, answered: false }, open[index]![0]);
    await tx.objectStore("state").put(renewed?.state ?? corrected.state, "state");
    await tx.done;
    return true;
  }
}

async function stateIn(store: { get(key: "state"): Promise<DeviceState | undefined> }): Promise<DeviceState> {
  const state = await store.get("state");
  if (!state) throw new Error("The database on this device has no state");
  return state;
}
