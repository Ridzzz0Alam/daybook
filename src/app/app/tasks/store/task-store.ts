import { receiveSnapshot, type Snapshot } from "./receive";
import type { SaveResult } from "../actions/save-result";
import type { Shown } from "../../sync/screen/from-copy";
import { type Change, placeTask, receiveRestored, removeTask, type TaskState } from "./task-state";

/** A change that was not saved, with what the user can do about it. `scope` says which part of the page shows it. */
export type Failure = { key: number; scope: string; message: string; retry?: () => void };

export type TaskView = TaskState & { failures: readonly Failure[] };

export type Outcome = SaveResult["status"] | "failed";

const EMPTY: TaskView = { tasks: new Map(), lists: new Map(), tags: new Map(), failures: [] };

/** A page that the server rendered does not say when it read the database. It may be this much older than a change. */
const RECENT_MS = 10_000;

/**
 * The tasks that the browser knows. It keeps what the server confirmed apart from the changes that are still being
 * saved, and shows the second applied to the first. So undoing a change that failed is leaving it out: every other
 * change stays, whatever the order in which the answers arrive.
 *
 * Once it has the copy on the device (`showCopy`), that takes the place of what the server sends. As long as something is
 * being saved it stays as it was, with the changes on top, so that no change shows twice.
 */
export class TaskStore {
  #saved: TaskState = EMPTY;
  #pending: readonly Change[] = [];
  #view: TaskView = EMPTY;
  #failures: readonly Failure[] = [];
  #failureCount = 0;
  #version = 0;
  #savedAt = new Map<string, number>();
  #received = new WeakSet<Snapshot>();
  #listeners = new Set<() => void>();
  #waiting: (() => void)[] = [];
  #lastSent: Promise<unknown> = Promise.resolve();
  #copy: Shown | null = null;

  /** Text that could not be saved and whose field is closed, by field. It is there again when the field opens. */
  readonly drafts = new Map<string, string>();
  /** What a draft was typed over. Its `clock` (`notesClock`) is only known with the copy on the device. */
  readonly draftBases = new Map<string, { text: string | undefined; clock: string | null | undefined }>();

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly getView = (): TaskView => this.#view;

  /** What the copy on the device has, or `null` as long as the screens show what the server sends. */
  readonly getCopy = (): Shown | null => this.#copy;

  showCopy(copy: Shown): void {
    this.#copy = copy;
    if (this.#pending.length === 0) this.#saved = copy.tasks;
    this.#emit();
  }

  /** For rendering on the server, and for the browser's first render, which must be the same. */
  readonly getServerView = (): TaskView => EMPTY;

  #emit(): void {
    const state = this.#pending.reduce((current, change) => change.apply(current), this.#saved);
    this.#view = { ...state, failures: this.#failures };
    for (const listener of this.#listeners) listener();
  }

  /**
   * Shows a change at once, sends it, and leaves it out again if it was not saved. Changes are sent one at a time, so
   * that a subtask is there before its task is completed. Next.js does the same for server actions, but not when the
   * address changes meanwhile, as it does when a task is opened.
   */
  async save(change: Change, send: () => Promise<SaveResult>): Promise<Outcome> {
    this.#pending = [...this.#pending, change];
    this.#version += 1;
    this.#emit();
    const sent = this.#lastSent.then(send).catch(() => ({ status: "failed" as const }));
    this.#lastSent = sent;
    const result = await sent;
    this.#pending = this.#pending.filter((other) => other !== change);
    if (result.status === "saved") {
      if (change.settle) {
        this.#saved = change.settle(this.#saved, result);
      } else {
        const next = change.apply(this.#saved);
        const placed = result.position ? placeTask(next, change.id, result.position) : next;
        this.#saved = result.task ? receiveRestored(placed, result.task) : placed;
      }
      this.#savedAt.set(change.id, performance.now());
    }
    if (this.#copy && this.#pending.length === 0) this.#saved = this.#copy.tasks;
    this.#emit();
    if (this.#pending.length === 0) for (const resolve of this.#waiting.splice(0)) resolve();
    return result.status;
  }

  /** Until nothing is being saved. */
  async whenSaved(): Promise<void> {
    if (this.#pending.length > 0) await new Promise<void>((resolve) => this.#waiting.push(resolve));
  }

  /**
   * Reads from the server while nothing is being saved, and reads again if something was changed meanwhile. So the
   * answer always fits what the browser has. `fetchData` gets the state that the answer will be added to. With the copy on
   * the device there is nothing to read.
   */
  async read<Data>(fetchData: (state: TaskState) => Promise<Data>, apply: (state: TaskState, data: Data) => TaskState): Promise<void> {
    for (;;) {
      if (this.#pending.length > 0) await this.whenSaved();
      if (this.#copy) return;
      const version = this.#version;
      const data = await fetchData(this.#saved).catch((error: unknown) => {
        if (!this.#copy) throw error;
      });
      if (this.#copy || data === undefined) return;
      if (version !== this.#version) continue;
      this.#saved = apply(this.#saved, data);
      this.#emit();
      return;
    }
  }

  /** `view` with a snapshot in it that came with the page. Rendering may not change the store; `receive` does. */
  withSnapshot(view: TaskView, snapshot: Snapshot): TaskView {
    if (view !== EMPTY && (this.#copy || this.#received.has(snapshot))) return view;
    return { ...receiveSnapshot(view, snapshot, this.#newerThanSnapshots()), failures: view.failures };
  }

  /** Takes a snapshot in, once: going back in the browser shows the page with the old one again. */
  receive(snapshot: Snapshot): void {
    if (this.#copy || this.#received.has(snapshot)) return;
    this.#received.add(snapshot);
    this.#saved = receiveSnapshot(this.#saved, snapshot, this.#newerThanSnapshots());
    this.#emit();
  }

  #newerThanSnapshots() {
    const since = performance.now() - RECENT_MS;
    const saved = [...this.#savedAt].filter(([, savedAt]) => savedAt > since).map(([id]) => id);
    const recent = new Set([...saved, ...this.#pending.map((change) => change.id)]);
    if (recent.size === 0) return undefined;
    return ({ id, parentId }: { id: string; parentId: string | null }) =>
      recent.has(id) || (parentId !== null && recent.has(parentId));
  }

  remove(id: string): void {
    this.#saved = removeTask(this.#saved, id);
    this.#emit();
  }

  fail(failure: Omit<Failure, "key">): void {
    this.#failureCount += 1;
    this.#failures = [...this.#failures, { ...failure, key: this.#failureCount }];
    this.#emit();
  }

  dismiss(key: number): void {
    this.#failures = this.#failures.filter((failure) => failure.key !== key);
    this.#emit();
  }
}
