import type { Change, NewChange, Problem, Row, Waiting } from "./device-db";
import { databaseName } from "./device-db";
import { DeviceStore, keyOf } from "./device-store";
import { SyncEngine, type SyncEnd } from "./engine";
import type { SyncServer } from "./server";

export type DeviceView = {
  /** As the server confirmed them, by `keyOf`. */
  rows: ReadonlyMap<string, Row>;
  waiting: readonly Waiting[];
  problems: readonly Problem[];
  /** Whether everything was downloaded once. */
  isComplete: boolean;
  syncedAt: number | null;
  /** How the last sync ended. `closed`: a newer page took over the database, so this one has to be loaded again. */
  status: SyncEnd | "starting" | "closed";
};

/** A tab that the system has put to sleep may keep the lock. After this, another one takes it: the store keeps two from doing harm. */
const LONGEST_WAIT_MS = 120_000;

/** Runs in one tab at a time. Without an answer: another tab took the lock away, and does the work now. */
async function alone<Result>(name: string, run: () => Promise<Result>): Promise<Result | undefined> {
  let hasStarted = false;
  const start = () => {
    hasStarted = true;
    return run();
  };
  try {
    return await navigator.locks.request(name, { signal: AbortSignal.timeout(LONGEST_WAIT_MS) }, start);
  } catch (error) {
    const reason = error instanceof DOMException ? error.name : "";
    if (hasStarted && reason === "AbortError") return undefined;
    if (hasStarted || reason !== "TimeoutError") throw error;
    return navigator.locks.request(name, { steal: true }, start);
  }
}

/**
 * The copy on the device as one tab sees it. All tabs of a browser share the database; each reads from it what it shows, also after a change
 * of its own, so they cannot differ.
 */
export class Device {
  private view: DeviceView = { rows: new Map(), waiting: [], problems: [], isComplete: false, syncedAt: null, status: "starting" };
  private readonly listeners = new Set<() => void>();
  private readonly channel: BroadcastChannel;
  private readonly engine: SyncEngine;
  private revisions: number[] = [];
  private readonly blocks = new Map<number, Row[]>();
  private reading: Promise<void> = Promise.resolve();
  private running: Promise<void> | null = null;
  private isAskedAgain = false;

  private constructor(
    private readonly name: string,
    private readonly store: DeviceStore,
    server: SyncServer,
    private readonly now: () => number,
  ) {
    this.engine = new SyncEngine(store, server, { now, changed: () => void this.tell().catch(reportError) });
    this.channel = new BroadcastChannel(name);
    this.channel.onmessage = () => void this.refresh().catch(reportError);
  }

  static async open(userId: string, server: SyncServer, now: () => number = Date.now): Promise<Device> {
    const opened: { device?: Device } = {};
    const store = await DeviceStore.open(userId, { now, onClosed: () => opened.device?.show({ status: "closed" }) });
    const device = new Device(databaseName(userId), store, server, now);
    opened.device = device;
    await device.refresh();
    return device;
  }

  getView = (): DeviceView => this.view;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Keeps what the user did, shows it in every tab, and starts to send it. When this ends, it is safe on the device. */
  async add(...changes: NewChange[]): Promise<Change[]> {
    const added = await this.store.add(changes);
    await this.tell();
    void this.sync();
    return added;
  }

  /** Sends and receives. While that runs, asking again makes it run once more, for what came after it had started. */
  sync(): Promise<void> {
    if (this.running) this.isAskedAgain = true;
    this.running ??= this.runSync()
      .catch((error: unknown) => {
        // Closing in the middle takes the database away. What is stored is whole, and the next page goes on.
        if (!this.isClosed()) throw error;
      })
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }

  /** Whether some tab received everything less than this long ago, and nothing waits. */
  isFresh(milliseconds: number): boolean {
    const { syncedAt, waiting } = this.view;
    const age = this.now() - (syncedAt ?? 0);
    return syncedAt !== null && age >= 0 && age < milliseconds && waiting.length === 0;
  }

  /** Reads what is new in the database. One after the other, so that an older answer never replaces a newer one. */
  refresh(): Promise<void> {
    // One that failed must not stop the next.
    this.reading = this.reading.catch(() => {}).then(() => this.readNew());
    return this.reading;
  }

  close(): void {
    this.show({ status: "closed" });
    this.channel.close();
    this.store.close();
  }

  private isClosed = () => this.view.status === "closed";

  private async runSync(): Promise<void> {
    do {
      this.isAskedAgain = false;
      if (this.isClosed()) return;
      const end = await alone(this.name, () => this.engine.run());
      await this.refresh();
      this.show({ status: end ?? "done" });
      if (end !== "done") return;
    } while (this.isAskedAgain);
  }

  private async tell(): Promise<void> {
    if (this.isClosed()) return;
    this.channel.postMessage("changed");
    await this.refresh();
  }

  private async readNew(): Promise<void> {
    if (this.isClosed()) return;
    const contents = await this.store.read(this.revisions).catch((error: unknown) => {
      if (!this.isClosed()) throw error;
    });
    if (!contents) return;
    const { state, blocks, waiting, problems } = contents;
    this.revisions = state.revisions;
    for (const [block, rows] of blocks) this.blocks.set(block, rows);
    const rows = blocks.size === 0 ? this.view.rows : new Map([...this.blocks.values()].flat().map((row) => [keyOf(row), row]));
    this.show({ rows, waiting, problems, isComplete: state.cursor !== null, syncedAt: state.syncedAt });
  }

  private show(part: Partial<DeviceView>): void {
    // Closed is for good.
    this.view = { ...this.view, ...part, ...(this.isClosed() ? { status: "closed" } : {}) };
    for (const listener of this.listeners) listener();
  }
}
