import { uuidv7 } from "@/lib/ids/uuidv7";
import { stayHere } from "./account/account";
import { alone } from "./alone";
import { tick } from "./clock";
import type { Change, DeviceState, NewChange, Problem, Row, Waiting } from "./device-db";
import { databaseName } from "./device-db";
import { BlockedError, DeviceStore, keyOf } from "./device-store";
import { SyncEngine, type SyncEnd } from "./engine";
import { nameOf } from "./name-of";
import { isGuess } from "./predict/occurrences";
import { predict } from "./predict/predict";
import type { Undo } from "./predict/undo";
import type { SyncServer } from "./server";

/** Whether it is about a row whose real id only the server knows. */
const namesGuess = (change: NewChange): boolean =>
  ("entity" in change ? [change.entityId, change.fields.parentId] : [change.input.id]).some((id) => typeof id === "string" && isGuess(id));

export type DeviceView = {
  /** As the server confirmed them, by `keyOf`. */
  rows: ReadonlyMap<string, Row>;
  /** With the waiting changes on top. This is what the user sees. */
  shown: ReadonlyMap<string, Row>;
  waiting: readonly Waiting[];
  problems: readonly Problem[];
  /** Whether everything was downloaded once. */
  isComplete: boolean;
  syncedAt: number | null;
  /** How the last sync ended. `closed`: a newer page took over the database, so this one has to be loaded again. */
  status: SyncEnd | "starting" | "closed";
};

/**
 * The copy on the device as one tab sees it. All tabs of a browser share the database; each reads from it what it shows, also after a change
 * of its own, so they cannot differ.
 */
export class Device {
  private view: DeviceView = { rows: new Map(), shown: new Map(), waiting: [], problems: [], isComplete: false, syncedAt: null, status: "starting" };
  private readonly listeners = new Set<() => void>();
  private readonly channel: BroadcastChannel;
  private readonly engine: SyncEngine;
  private revisions: number[] = [];
  private readonly blocks = new Map<number, Row[]>();
  private reading: Promise<void> = Promise.resolve();
  private running: Promise<SyncEnd | null> | null = null;
  private state: DeviceState | null = null;
  /** By task. An "Undo" can come long after the change that it takes back was sent. */
  private readonly undos = new Map<string, Undo | null>();
  private isAskedAgain = false;

  private constructor(
    private readonly userId: string,
    private readonly name: string,
    private readonly store: DeviceStore,
    server: SyncServer,
    private timeZone: string,
    private readonly now: () => number,
  ) {
    this.engine = new SyncEngine(store, server, { now, changed: () => void this.tell().catch(reportError) });
    this.channel = new BroadcastChannel(name);
    this.channel.onmessage = () => void this.refresh().catch(reportError);
  }

  /** `timeZone` is that of the user's settings, which says what "today" is. */
  static async open(userId: string, server: SyncServer, timeZone: string, now: () => number = Date.now): Promise<Device> {
    const opened: { device?: Device } = {};
    const store = await DeviceStore.open(userId, { now, onClosed: () => opened.device?.show({ status: "closed" }) });
    const device = new Device(userId, databaseName(userId), store, server, timeZone, now);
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
    const names = changes.map((change) => nameOf(change, this.view.shown));
    const write = () => this.store.add(changes, this.undos, names);
    const added = await write().catch(async (error: unknown) => {
      if (!(error instanceof BlockedError) || (await this.isSigningOut())) throw error;
      // The tab that was signing out was closed in the middle, and the user goes on here. The next start must not finish it: that would
      // delete what they write now.
      stayHere(this.userId);
      await this.store.setBlocked(false);
      return write();
    });
    await this.tell();
    void this.sync().catch(reportError);
    return added;
  }

  /** The same, but does nothing and gives `null` if the server would refuse one of them, as far as this device knows. */
  async propose(...changes: NewChange[]): Promise<Change[] | null> {
    if (!this.state || changes.some(namesGuess)) return null;
    let state = this.state;
    const trial = changes.map((change): Waiting => {
      const next = tick(state, this.now());
      state = next;
      const undo = "action" in change && change.action === "undo" ? this.undos.get(String(change.input.id)) : null;
      return { change: { id: uuidv7(), hlc: next.latestHlc, ...change }, answered: false, ...(undo && { undo }) };
    });
    return predict(this.view.shown, trial, this.timeZone).refused.size > 0 ? null : this.add(...changes);
  }

  /**
   * Lets no tab write any more, for signing out. The answer allows it again. `null`: another tab is signing out. If this tab is closed meanwhile,
   * the browser gives the lock back, and the next change finds that out.
   */
  async block(): Promise<(() => Promise<void>) | null> {
    const held = Promise.withResolvers<boolean>();
    const { promise: isOver, resolve: release } = Promise.withResolvers<void>();
    navigator.locks
      .request(this.signOutLock, { ifAvailable: true }, async (lock) => {
        held.resolve(lock !== null);
        if (lock) await isOver;
      })
      .catch(held.reject);
    if (!(await held.promise)) return null;
    try {
      await this.store.setBlocked(true);
    } catch (error) {
      release();
      throw error;
    }
    return async () => {
      try {
        await this.store.setBlocked(false);
      } finally {
        release();
      }
    };
  }

  /** Sends what waits, for as long as it gets on or until `longestMs` are over. Gives how many changes are left. */
  async sendAll(longestMs = 30_000): Promise<number> {
    const { promise: isLate, resolve } = Promise.withResolvers<"late">();
    const timer = setTimeout(() => resolve("late"), longestMs);
    try {
      // With nothing to send, a server that does not answer must not hold this up.
      if ((await this.store.countUnsent()) === 0) return 0;
      for (;;) {
        const end = await Promise.race([this.sync(), isLate]);
        const left = await this.store.countUnsent();
        if (left === 0 || (end !== null && end !== "done")) return left;
        // Another tab is at it.
        await new Promise((next) => setTimeout(next, 100));
      }
    } finally {
      clearTimeout(timer);
    }
  }

  async dismissProblem(changeId: string): Promise<void> {
    await this.store.dismissProblem(changeId);
    await this.tell();
  }

  setTimeZone(timeZone: string): void {
    if (timeZone === this.timeZone) return;
    this.timeZone = timeZone;
    this.show({});
  }

  /** Sends and receives. Gives how it ended, or `null` if another tab does it. While that runs, asking again makes it run once more, for what came after it had started. */
  sync(): Promise<SyncEnd | null> {
    if (this.running) this.isAskedAgain = true;
    this.running ??= this.runSync()
      .catch((error: unknown) => {
        // Closing in the middle takes the database away. What is stored is whole, and the next page goes on.
        if (!this.isClosed()) throw error;
        return null;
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

  private get signOutLock(): string {
    return `${this.name}-sign-out`;
  }

  private async isSigningOut(): Promise<boolean> {
    const { held = [] } = await navigator.locks.query();
    return held.some(({ name }) => name === this.signOutLock);
  }

  private isClosed = () => this.view.status === "closed";

  private async runSync(): Promise<SyncEnd | null> {
    for (;;) {
      this.isAskedAgain = false;
      if (this.isClosed()) return null;
      const end = await alone(this.name, () => this.engine.run());
      await this.refresh();
      // Another tab took over, and tells this one what comes of it.
      if (!end) return null;
      this.show({ status: end });
      if (end !== "done" || !this.isAskedAgain) return end;
    }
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
    this.state = state;
    for (const [block, rows] of blocks) this.blocks.set(block, rows);
    const rows = blocks.size === 0 ? this.view.rows : new Map([...this.blocks.values()].flat().map((row) => [keyOf(row), row]));
    this.show({ rows, waiting, problems, isComplete: state.cursor !== null, syncedAt: state.syncedAt });
  }

  private show(part: Partial<DeviceView>): void {
    // Closed is for good.
    const view = { ...this.view, ...part, ...(this.isClosed() ? { status: "closed" as const } : {}) };
    // Only these three say what is shown.
    if (Object.keys(part).length === 0 || part.rows || part.waiting) {
      const { rows, undos } = predict(view.rows, view.waiting, this.timeZone);
      for (const [task, undo] of undos) this.undos.set(task, undo);
      view.shown = rows;
    }
    this.view = view;
    for (const listener of this.listeners) listener();
  }
}
