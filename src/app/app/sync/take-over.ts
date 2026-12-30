import type { ActionGate, GateProblem } from "../actions/action-gate";
import type { ServerActions } from "../actions/actions";
import type { TaskStore } from "../tasks/store/task-store";
import { deviceActions } from "./actions/device-actions";
import type { Device } from "./device";
import type { SyncEnd } from "./engine";
import { screensFrom } from "./screen/from-copy";

/** Another tab that syncs does not always have something new to tell. */
const LONGEST_WAIT_MS = 2_000;

/** What it means for changes that wait, if a sync ends like this before everything was downloaded once. */
const PROBLEMS: Record<Exclude<SyncEnd, "done">, GateProblem> = {
  unreachable: "unreachable",
  signed_out: "signed_out",
  update_needed: "update_needed",
  other_user: "other_user",
};

/**
 * Lets the screens show the copy, and lets changes through to it. Not before it has synced: the page from the server may be newer. If that
 * fails, a complete copy is the best there is. Without a complete one there is nowhere to keep a change, so those that wait are refused,
 * until it can be downloaded.
 *
 * In the frame nothing came from the server, so there is nothing to wait for but a complete copy.
 *
 * `shown` is when they do.
 */
export function takeOver(
  device: Device,
  { store, gate, server, isFrame }: { store: TaskStore; gate: ActionGate; server: ServerActions; isFrame: boolean },
  timeZone: () => string,
): { shown: Promise<void>; stop: () => void } {
  let isStopped = false;
  let tryNow = () => {};
  const { promise: shown, resolve } = Promise.withResolvers<void>();
  const cleanUps: (() => void)[] = [() => gate.close()];

  /** Until something is new on the device or the user wants to try again. With `longestMs`, not longer than that. */
  const news = (isNews: () => boolean, longestMs?: number) =>
    new Promise<void>((next) => {
      const done = () => {
        clearTimeout(timer);
        unsubscribe();
        next();
      };
      const timer = longestMs === undefined ? undefined : setTimeout(done, longestMs);
      const unsubscribe = device.subscribe(() => isNews() && done());
      tryNow = done;
    });

  /** Shows what the copy has, again whenever it changes. */
  function show(): void {
    let last: unknown;
    const update = () => {
      const { shown } = device.getView();
      if (shown === last) return;
      last = shown;
      const screens = screensFrom(shown);
      if (screens) store.showCopy(screens);
    };
    cleanUps.push(device.subscribe(update));
    update();
    resolve();
  }

  function begin(): void {
    show();
    gate.open(deviceActions(device, server, (id) => store.getCopy()?.tasks.tasks.get(id), timeZone));
  }

  /** Gives why it failed, or nothing if another tab does it. */
  async function sync(): Promise<SyncEnd | "storage" | null> {
    try {
      return await device.sync();
    } catch (error) {
      reportError(error);
      return "storage";
    }
  }

  async function start(): Promise<void> {
    while (!isStopped) {
      if (isFrame && device.getView().isComplete) return begin();
      const end = await sync();
      const { isComplete, status } = device.getView();
      if (isStopped) return;
      // A newer page took the database over.
      if (status === "closed") return gate.failForGood("update_needed");
      if (isComplete && end !== null) return begin();
      if (end === null || end === "done") {
        await news(() => true, LONGEST_WAIT_MS);
        continue;
      }
      gate.fail(end === "storage" ? end : PROBLEMS[end]);
      // `keepInSync` tries again by itself where that can help. Here it would only download everything again and again.
      await news(() => device.getView().isComplete || device.getView().status === "closed");
    }
  }

  gate.retryWith(() => tryNow());
  void start().catch((error: unknown) => {
    reportError(error);
    gate.failForGood("storage");
  });
  return {
    shown,
    stop: () => {
      isStopped = true;
      for (const cleanUp of cleanUps) cleanUp();
    },
  };
}
