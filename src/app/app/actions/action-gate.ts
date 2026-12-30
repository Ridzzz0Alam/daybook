import type { Actions } from "./actions";

/**
 * Why there is no copy on the device to save changes in. `storage`: the browser cannot keep one. `unreachable`: it could not be downloaded.
 * The others need the page to be loaded again.
 */
export type GateProblem = "storage" | "unreachable" | "signed_out" | "update_needed" | "other_user";

export type GateView = {
  /** When the first change began to wait for the copy, or `null` if none does. It is only in the memory of this page. */
  heldSince: number | null;
  problem: GateProblem | null;
  /** Whether a change was refused since the page was opened, because there is no copy. */
  hasRefused: boolean;
  isTrying: boolean;
};

/** No change may wait for longer without an answer. */
export const LONGEST_HOLD_MS = 60_000;

type Waiter = { go: (target: Actions) => void; refuse: (error: Error) => void };

/**
 * All changes go through here to the copy on the device. Until that is ready they wait. If it cannot be made ready they fail, so that the
 * screen says for each one that it was not saved, and keeps what the user typed. Nothing waits for ever, and nothing is dropped in silence.
 */
export class ActionGate {
  private target: Actions | null = null;
  private readonly waiters = new Set<Waiter>();
  private running = 0;
  private isRefusing = false;
  private retry: (() => void) | null = null;
  /** Whether that can only say again that there is no copy. */
  private isFinal = false;
  private view: GateView = { heldSince: null, problem: null, hasRefused: false, isTrying: false };
  private readonly listeners = new Set<() => void>();
  /** The same object all the time. */
  readonly actions: Actions;

  constructor() {
    this.actions = new Proxy({} as Actions, { get: (_, name) => (input: never) => this.run(name as keyof Actions, input) });
  }

  readonly getView = (): GateView => this.view;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** No change is on its way. */
  get isIdle(): boolean {
    return this.running === 0;
  }

  /** Whether changes wait that would be lost with this page. */
  get isHolding(): boolean {
    return this.waiters.size > 0;
  }

  /** The copy is ready. What waits goes there, in the order in which it came. */
  open(target: Actions): void {
    this.target = target;
    const waiters = [...this.waiters];
    this.waiters.clear();
    this.show({ heldSince: null, problem: null, isTrying: false });
    for (const { go } of waiters) go(target);
  }

  /** The copy is no longer in use, and another one may come. */
  close(): void {
    this.target = null;
  }

  /** There is no copy, and what waits is refused. `open` can still come later. */
  fail(problem: GateProblem): void {
    if (this.target) return;
    const waiters = [...this.waiters];
    this.waiters.clear();
    // The task store sends one change after the other, so those behind the first arrive only now. They were made before this too.
    this.isRefusing = true;
    setTimeout(() => (this.isRefusing = false));
    this.show({ heldSince: null, problem, isTrying: false, hasRefused: this.view.hasRefused || waiters.length > 0 });
    for (const { refuse } of waiters) refuse(new Error(`There is no copy on this device: ${problem}`));
  }

  /** The same, but this page cannot get a copy any more. Whoever tries again hears that at once. */
  failForGood(problem: GateProblem): void {
    this.retryWith(() => this.fail(problem));
    this.isFinal = true;
    this.fail(problem);
  }

  /** How to try again to get a copy. It has to end in `open` or `fail`. */
  retryWith(retry: () => void): void {
    this.retry = retry;
    this.isFinal = false;
  }

  /** False if this page has no way to get one. */
  tryAgain(): boolean {
    if (!this.retry) return false;
    if (this.target || this.view.isTrying) return true;
    this.show({ isTrying: true });
    this.retry();
    return !this.isFinal;
  }

  private async run(name: keyof Actions, input: never): Promise<unknown> {
    this.running += 1;
    try {
      const target = this.target ?? (await this.opened());
      return await (target[name] as (given: never) => Promise<unknown>)(input);
    } finally {
      this.running -= 1;
    }
  }

  private opened(): Promise<Actions> {
    const { problem } = this.view;
    if (problem && this.isRefusing) return Promise.reject(new Error(`There is no copy on this device: ${problem}`));
    const { promise, resolve: go, reject: refuse } = Promise.withResolvers<Actions>();
    this.waiters.add({ go, refuse });
    if (this.view.heldSince === null) this.show({ heldSince: Date.now() });
    // The user tries a change again, or makes another one. That is a reason to try to get a copy again.
    if (problem) this.tryAgain();
    const timer = setTimeout(() => this.fail(this.view.problem ?? "unreachable"), LONGEST_HOLD_MS);
    return promise.finally(() => clearTimeout(timer));
  }

  private show(part: Partial<GateView>): void {
    this.view = { ...this.view, ...part };
    for (const listener of [...this.listeners]) listener();
  }
}
