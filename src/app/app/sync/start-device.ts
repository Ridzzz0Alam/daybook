import { type ActionSwitch, serverActions } from "../actions/action-switch";
import type { TaskStore } from "../tasks/store/task-store";
import { Device } from "./device";
import { keepInSync } from "./keep-in-sync";
import { serverFor } from "./server";
import { takeOver } from "./take-over";

type Screens = { store: TaskStore; actionSwitch: ActionSwitch };

/** Opens the copy of this user, keeps it up to date, and lets the screens show it as soon as it is. `timeZone` is asked every time. */
export async function startDevice(userId: string, screens: Screens, timeZone: () => string): Promise<{ device: Device; stop: () => void }> {
  const device = await Device.open(userId, serverFor(userId), timeZone());
  const stopSync = keepInSync(device);
  const stopScreens = takeOver(device, { ...screens, server: serverActions }, timeZone);
  return {
    device,
    stop: () => {
      stopScreens();
      stopSync();
      device.close();
    },
  };
}
