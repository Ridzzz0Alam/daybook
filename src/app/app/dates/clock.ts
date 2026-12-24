/**
 * The browser's clock, to the minute. Dates of tasks have no seconds, and in every zone a day begins on a full minute. So
 * one timer for each minute is enough for "Today" at midnight and for a task that is overdue from 17:00.
 */

const MINUTE = 60_000;

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setTimeout> | undefined;

/** The start of the current minute, in milliseconds. */
export const currentMinute = (): number => Math.floor(Date.now() / MINUTE) * MINUTE;

function waitForNextMinute(): void {
  clearTimeout(timer);
  // Nobody sees a hidden page. It gets the time when it shows again.
  if (document.visibilityState === "visible") timer = setTimeout(tick, MINUTE - (Date.now() % MINUTE));
}

function tick(): void {
  waitForNextMinute();
  for (const listener of [...listeners]) listener();
}

/** Calls `listener` at every full minute while the page is visible, and when the user comes back to it. */
export function subscribeToMinutes(listener: () => void): () => void {
  if (listeners.size === 0) {
    document.addEventListener("visibilitychange", tick);
    // After sleep the page may never have been hidden, and its timer is late.
    window.addEventListener("focus", tick);
    waitForNextMinute();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    document.removeEventListener("visibilitychange", tick);
    window.removeEventListener("focus", tick);
    clearTimeout(timer);
  };
}
