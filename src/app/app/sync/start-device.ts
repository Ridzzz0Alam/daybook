import { Device } from "./device";
import { keepInSync } from "./keep-in-sync";
import { serverFor } from "./server";

/** Opens the copy of this user and keeps it up to date. */
export async function startDevice(userId: string): Promise<{ device: Device; stop: () => void }> {
  const device = await Device.open(userId, serverFor(userId));
  const stopSync = keepInSync(device);
  return {
    device,
    stop: () => {
      stopSync();
      device.close();
    },
  };
}
