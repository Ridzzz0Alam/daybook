import type { ActionSwitch, Actions } from "../actions/action-switch";
import type { TaskStore } from "../tasks/store/task-store";
import { deviceActions } from "./actions/device-actions";
import type { Device } from "./device";
import { screensFrom } from "./screen/from-copy";

/** Another tab that syncs does not always have something new to tell. */
const LONGEST_WAIT_MS = 2_000;

/**
 * Lets the screens show the copy, and make changes in it. Not before it has everything that they show already: it must have been synced
 * after the last change that went to the server. If the server cannot be reached, a complete copy is the best there is, as long as it
 * answered no change of this page: it could have saved something that the copy does not have.
 *
 * In the frame nothing came from the server, so there is nothing to wait for but a complete copy.
 *
 * `shown` is when they do.
 */
export function takeOver(
  device: Device,
  { store, actionSwitch, server, isFrame }: { store: TaskStore; actionSwitch: ActionSwitch; server: Actions; isFrame: boolean },
  timeZone: () => string,
): { shown: Promise<void>; stop: () => void } {
  let isStopped = false;
  const { promise: shown, resolve } = Promise.withResolvers<void>();
  const cleanUps: (() => void)[] = [];

  const changed = () =>
    new Promise<void>((next) => {
      const done = () => {
        clearTimeout(timer);
        unsubscribe();
        next();
      };
      const timer = setTimeout(done, LONGEST_WAIT_MS);
      const unsubscribe = device.subscribe(done);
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
    actionSwitch.goTo(deviceActions(device, server, (id) => store.getCopy()?.tasks.tasks.get(id), timeZone));
    show();
  }

  async function start(): Promise<void> {
    while (!isStopped) {
      if (isFrame && device.getView().isComplete) return begin();
      const { started } = actionSwitch;
      const isQuiet = actionSwitch.isIdle;
      const end = await device.sync();
      const { isComplete, status } = device.getView();
      if (isStopped || status === "closed") return;
      const isUnchanged = isQuiet && actionSwitch.started === started;
      if (isComplete && isUnchanged && (end === "done" || (end === "unreachable" && actionSwitch.answered === 0))) {
        return begin();
      }
      await changed();
    }
  }

  void start().catch(reportError);
  return {
    shown,
    stop: () => {
      isStopped = true;
      for (const cleanUp of cleanUps) cleanUp();
    },
  };
}
