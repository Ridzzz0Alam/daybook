import type { Device } from "../device";
import { forget, startLeaving, stayHere } from "./account";

/**
 * `left`: the session is over and the copy deleted. `unsaved_text`: a field has text that could not be saved. `new_problem`: something was refused
 * while it was sent just now, and the user has not seen that.
 */
export type SignOutEnd = "left" | "cancelled" | "failed" | "other_tab" | "unsaved_text" | "new_problem";

export type SignOutSteps = {
  /** Saves what is still being typed. False if some of it could not be saved. */
  settle: () => Promise<boolean>;
  /** Asks whether so many changes may be lost. */
  confirmLoss: (count: number) => Promise<boolean>;
  /** False if the server could not be reached. A session that is over already is no error. */
  endSession: () => Promise<boolean>;
};

/**
 * Signs out without losing a change that the user did not agree to lose, and without leaving anything on the device. From the moment
 * when changes are counted, no tab can add one. `device`: nothing if this browser cannot keep a copy.
 */
export async function signOut(userId: string, device: Device | null, steps: SignOutSteps): Promise<SignOutEnd> {
  if (!(await steps.settle())) return "unsaved_text";
  const allowChanges = device ? await device.block() : async () => {};
  if (!allowChanges) return "other_tab";

  let isOver = false;
  try {
    if (device) {
      const known = new Set(device.getView().problems.map(({ change }) => change.id));
      const left = await device.sendAll();
      if (device.getView().problems.some(({ change }) => !known.has(change.id))) return "new_problem";
      if (left > 0 && !(await steps.confirmLoss(left))) return "cancelled";
    }
    startLeaving(userId);
    isOver = await steps.endSession().catch(() => false);
    if (!isOver) {
      stayHere(userId);
      return "failed";
    }
    device?.close();
    await forget(userId);
    return "left";
  } finally {
    if (!isOver) await allowChanges();
  }
}
