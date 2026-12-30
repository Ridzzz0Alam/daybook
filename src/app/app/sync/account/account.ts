import { deleteDB } from "idb";
import { databaseName } from "../device-db";
import { dropProfile } from "../offline/profile";
import type { Unsettled } from "./settle";

/**
 * Who uses this device, for all tabs. It is kept outside the databases of the users, because it says which of those are to be deleted.
 *
 * Signing out has two steps that can each be interrupted: the server ends the session, then the copy is deleted. `ending` says that the
 * user has agreed and the first one was started, `ended` that only the second is left.
 */
type Leaving = "ending" | "ended";

const LEAVING = "daybook-leaving";
const CHANNEL = "daybook-account";

/** Another tab that does not let go of the database holds the deletion up. It goes on by itself, or at the next start. */
const LONGEST_DELETION_MS = 2_000;

/** Tabs answer at once, also those in the background. */
const LONGEST_ANSWER_MS = 300;

type Message = { kind: "here" | "left" | "any_unsaved"; userId: string } | { kind: "unsaved"; userId: string; text: Unsettled };

let channel: BroadcastChannel | undefined;
/** One for the whole page, so that a page never hears itself. */
const accountChannel = () => (channel ??= new BroadcastChannel(CHANNEL));

function readLeaving(): Record<string, Leaving> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(LEAVING) ?? "{}");
    if (typeof stored !== "object" || stored === null) return {};
    return Object.fromEntries(Object.entries(stored).filter((entry): entry is [string, Leaving] => entry[1] === "ending" || entry[1] === "ended"));
  } catch {
    // Storage is switched off, or something else wrote there.
    return {};
  }
}

function setLeaving(userId: string, step: Leaving | null): void {
  const others = Object.entries(readLeaving()).filter(([other]) => other !== userId);
  const next = Object.fromEntries(step ? [...others, [userId, step]] : others);
  try {
    if (Object.keys(next).length === 0) localStorage.removeItem(LEAVING);
    else localStorage.setItem(LEAVING, JSON.stringify(next));
  } catch {
    // Then an interrupted sign-out cannot be finished later. This one goes on.
  }
}

/** The user agreed to sign out, and nothing of theirs has to be kept on this device. */
export const startLeaving = (userId: string): void => setLeaving(userId, "ending");

/** It did not work, and they go on using Daybook. */
export const stayHere = (userId: string): void => setLeaving(userId, null);

/** The session is over: sends the other tabs away and deletes the copy. */
export async function forget(userId: string): Promise<void> {
  setLeaving(userId, "ended");
  await deleteCopy(userId, () => setLeaving(userId, null));
}

/**
 * The same without a connection, for all sign-outs that were interrupted: the users had agreed, so nothing of them stays. What is noted
 * stays noted for those whose session the server has not ended yet.
 */
export async function forgetOffline(): Promise<void> {
  const leaving = Object.entries(readLeaving());
  await Promise.all(leaving.map(([userId, step]) => (step === "ended" ? forget(userId) : deleteCopy(userId, () => {}))));
}

async function deleteCopy(userId: string, done: () => void): Promise<void> {
  dropProfile(userId);
  accountChannel().postMessage({ kind: "left", userId } satisfies Message);
  const deletion = deleteDB(databaseName(userId)).then(done);
  const { promise: isLate, resolve } = Promise.withResolvers<void>();
  const timer = setTimeout(resolve, LONGEST_DELETION_MS);
  await Promise.race([deletion, isLate]).finally(() => clearTimeout(timer));
}

/**
 * Finishes what an earlier page began and did not end. `signedInAs`: who has a session now, or nobody. True if the sign-out of just that user was
 * interrupted before the server was reached: then the session has to be ended first.
 */
export async function finishLeaving(signedInAs: string | null): Promise<boolean> {
  const all = Object.entries(readLeaving());
  const isHere = ([userId, step]: [string, Leaving]) => userId === signedInAs && step === "ending";
  await Promise.all(all.filter((entry) => !isHere(entry)).map(([userId]) => forget(userId)));
  return all.some(isHere);
}

/**
 * What another tab of this user would lose: text that was refused, because a field saves when its tab is left, or changes that are still
 * being saved there or wait for the copy (`busy`).
 */
export async function unsavedElsewhere(userId: string): Promise<Unsettled | null> {
  const { promise, resolve } = Promise.withResolvers<Unsettled | null>();
  const listener = ({ data }: MessageEvent<Message>) => {
    if (data.kind === "unsaved" && data.userId === userId) resolve(data.text);
  };
  accountChannel().addEventListener("message", listener);
  accountChannel().postMessage({ kind: "any_unsaved", userId } satisfies Message);
  const timer = setTimeout(() => resolve(null), LONGEST_ANSWER_MS);
  return promise.finally(() => {
    clearTimeout(timer);
    accountChannel().removeEventListener("message", listener);
  });
}

type Watcher = { onLeft: () => void; onOther: () => void; unsaved: () => Unsettled | null };

/**
 * Tells the other tabs who is signed in here, and hears from them. `onLeft`: this user signed out. `onOther`: somebody else signed in, so this page
 * shows what is not theirs. `unsaved`: what this page would lose.
 */
export function watchAccount(userId: string, { onLeft, onOther, unsaved }: Watcher): () => void {
  const listener = ({ data }: MessageEvent<Message>) => {
    if (data.kind === "left" && data.userId === userId) onLeft();
    if (data.kind === "here" && data.userId !== userId) onOther();
    const text = data.kind === "any_unsaved" && data.userId === userId ? unsaved() : null;
    if (text) accountChannel().postMessage({ kind: "unsaved", userId, text } satisfies Message);
  };
  accountChannel().addEventListener("message", listener);
  accountChannel().postMessage({ kind: "here", userId } satisfies Message);
  return () => accountChannel().removeEventListener("message", listener);
}

/** Loads another page in place of this one, without asking about text in a field: whoever calls this has seen to that. */
export function leavePage(url: string): void {
  window.addEventListener("beforeunload", (event) => event.stopImmediatePropagation(), { capture: true });
  window.location.replace(url);
}
