import type { Device } from "../device";
import type { Problem } from "../device-db";
import { changesText, titleOf } from "../status/sync-status";
import { forget, startLeaving, stayHere, unsavedElsewhere } from "./account";
import type { Unsettled } from "./settle";

/** `left`: the session is over and the copy deleted. `stopped`: `message` tells the user what to do before they can sign out. */
export type SignOutEnd = { end: "left" | "cancelled" } | { end: "stopped"; message: string };

const stopped = (message: string): SignOutEnd => ({ end: "stopped", message });

export const SIGN_OUT_FAILED = stopped("Could not sign out. Please try again.");

/** Names the field, because it may be on another page. */
function unsettledText(unsettled: Unsettled, where = ""): string {
  if (unsettled === "busy") return "Changes are still being saved. Please try again in a moment.";
  const { field, task } = unsettled;
  if (field === "title") return `The title of “${task}” is not saved${where}. Open the task and correct it, then sign out again.`;
  return `The notes of “${task}” are not saved${where}. Open the task and shorten or clear them, then sign out again.`;
}

/** The status in the frame has the name that this one gives. */
function refusedText(problems: readonly Problem[], added: Problem[]): string {
  const [first] = added;
  const what = added.length === 1 && first ? `A change to “${titleOf(first)}”` : changesText(added.length);
  const status = problems.length === 1 ? "1 problem" : `${problems.length} problems`;
  return `${what} could not be saved. Open “${status}” to see why and to copy your text, then sign out again.`;
}

export type SignOutSteps = {
  /** Saves what is still being typed. Gives what could not be saved. */
  settle: () => Promise<Unsettled | null>;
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
  /** Text that signing out would lose, in this tab or another one. */
  const findUnsaved = async (): Promise<SignOutEnd | null> => {
    const unsettled = await steps.settle();
    if (unsettled) return stopped(unsettledText(unsettled));
    const elsewhere = await unsavedElsewhere(userId);
    return elsewhere && stopped(unsettledText(elsewhere, " in another tab"));
  };

  const unsaved = await findUnsaved();
  if (unsaved) return unsaved;
  const allowChanges = device ? await device.block() : async () => {};
  if (!allowChanges) return stopped("Another tab is signing out. Go on there, or close that tab and sign out here again.");

  let isOver = false;
  try {
    if (device) {
      const known = new Set(device.getView().problems.map(({ change }) => change.id));
      const left = await device.sendAll();
      const { problems } = device.getView();
      // The user has not seen these. Next time they are known, and do not stop it again.
      const added = problems.filter(({ change }) => !known.has(change.id));
      if (added.length > 0) return stopped(refusedText(problems, added));
      if (left > 0 && !(await steps.confirmLoss(left))) return { end: "cancelled" };
    }
    // Sending can take a while, in which the user may have typed on. That cannot be saved now, but it stays in its field.
    const typedSince = await findUnsaved();
    if (typedSince) return typedSince;
    startLeaving(userId);
    isOver = await steps.endSession().catch(() => false);
    if (!isOver) {
      stayHere(userId);
      return SIGN_OUT_FAILED;
    }
    device?.close();
    await forget(userId);
    return { end: "left" };
  } finally {
    if (!isOver) await allowChanges();
  }
}
