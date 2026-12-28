import type { RefusalCode } from "@/modules/sync/domain/store";
import type { DeviceView } from "../device";
import type { Change, Problem } from "../device-db";

/** With a connection, a change is saved long before this. So nothing flickers in normal use. */
export const SLOW_MS = 5_000;

export type StatusKind = "problems" | "signed_out" | "update" | "offline" | "saving";

/** `long` is for the sidebar, `short` for the bar at the top of small screens. */
export type Status = { kind: StatusKind; long: string; short: string; label: string };

/** What the server has not answered yet. The others wait only until the copy has them too. */
export const countUnsent = (view: DeviceView): number => view.waiting.filter(({ answered }) => !answered).length;

export const changesText = (count: number): string => (count === 1 ? "1 change" : `${count} changes`);

export const needsUpdate = ({ status }: DeviceView): boolean => status === "update_needed" || status === "closed";

/** The one thing to say about sync, or nothing when all is well (`ui.md` 1). `isSlow`: something has been waiting for longer than `SLOW_MS`. */
export function statusOf(view: DeviceView, { isOnline, isSlow }: { isOnline: boolean; isSlow: boolean }): Status | null {
  const waiting = countUnsent(view);
  const count = view.problems.length;
  const status = (kind: StatusKind, long: string, short = long, label = long.toLowerCase()): Status => ({
    kind,
    long,
    short,
    label: `Sync status: ${label}`,
  });
  if (count > 0) return status("problems", count === 1 ? "1 problem" : `${count} problems`);
  if (view.status === "signed_out") return status("signed_out", "Sign in to save", "Sign in");
  if (needsUpdate(view)) return status("update", "Update needed");
  if (!isOnline && waiting === 0) return status("offline", "Offline");
  if (!isOnline) return status("offline", `Offline · ${waiting} waiting`, `${waiting} waiting`, `offline, ${changesText(waiting)} waiting`);
  if (waiting > 0 && isSlow) return status("saving", `Saving ${waiting}…`, undefined, `saving ${changesText(waiting)}`);
  return null;
}

/** What the panel says first, with what the user can do about it. */
export type Summary = { lines: string[]; action: "sign_in" | "update" | "try_now" | null };

export function summaryOf(view: DeviceView, isOnline: boolean): Summary {
  const waiting = countUnsent(view);
  if (view.status === "signed_out") {
    const line = waiting > 0 ? `You were signed out. Sign in as the same user to save ${changesText(waiting)}.` : "You were signed out. Sign in to go on.";
    return { lines: [line], action: "sign_in" };
  }
  if (needsUpdate(view)) return { lines: ["Daybook needs an update to go on saving. Your changes are kept."], action: "update" };
  if (!isOnline) {
    const kept = `${changesText(waiting)} ${waiting === 1 ? "is" : "are"} kept on this device and will be saved when you are back.`;
    const lines = ["You are offline.", ...(waiting > 0 ? [kept] : []), ...(view.isComplete ? [] : ["Not all tasks are on this device yet."])];
    return { lines, action: null };
  }
  if (view.status === "unreachable") return { lines: ["Daybook cannot be reached. It tries again by itself."], action: "try_now" };
  if (waiting > 0) return { lines: [`Saving ${changesText(waiting)}…`], action: "try_now" };
  return { lines: [view.problems.length > 0 ? "All other changes are saved." : "All changes are saved."], action: "try_now" };
}

const REASONS: Partial<Record<RefusalCode, string>> = {
  gone: "it was deleted for good on another device.",
  out_of_date: "the repeat was changed on another device.",
  taken: "there is already a tag with this name.",
};

export const reasonText = ({ code }: Problem): string => REASONS[code] ?? "Daybook could not accept this change.";

const KINDS: Record<string, string> = { folder: "A folder", list: "A list", column: "A column", tag: "A tag" };

/** The name of what a problem is about. */
export const titleOf = ({ change, about }: Problem): string => about ?? ("entity" in change ? KINDS[change.entity] : undefined) ?? "A task";

/** What the user typed for a change, so that it can be copied. */
export function typedIn(change: Change): string {
  if (!("entity" in change)) return "";
  const { title, name, notes } = change.fields;
  return [title, name, notes].filter((text) => typeof text === "string" && text.trim() !== "").join("\n\n");
}
