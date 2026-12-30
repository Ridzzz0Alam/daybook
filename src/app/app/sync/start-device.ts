import type { ActionGate } from "../actions/action-gate";
import type { TaskStore } from "../tasks/store/task-store";
import * as serverActions from "../trash/actions";
import { Device } from "./device";
import { keepInSync } from "./keep-in-sync";
import { serverFor } from "./server";
import { takeOver } from "./take-over";

type Screens = { store: TaskStore; gate: ActionGate };

/**
 * Opens the copy of this user, keeps it up to date, and lets the screens show it: as soon as it is up to date or, if there is nothing else
 * on the page (`isFrame`), as soon as it is whole. `timeZone` is asked every time.
 */
export async function startDevice(userId: string, screens: Screens, timeZone: () => string, isFrame: boolean): Promise<{ device: Device; shown: Promise<void>; stop: () => void }> {
  const device = await Device.open(userId, serverFor(userId), timeZone());
  const stopSync = keepInSync(device);
  const screensOfCopy = takeOver(device, { ...screens, server: serverActions, isFrame }, timeZone);
  return {
    device,
    shown: screensOfCopy.shown,
    stop: () => {
      screensOfCopy.stop();
      stopSync();
      device.close();
    },
  };
}
