import type { Device } from "./device";

const EVERY_MS = 60_000;
/** After a failure. Doubles up to `EVERY_MS`. */
const FIRST_RETRY_MS = 5_000;

/**
 * Syncs at the start, when the page becomes visible or gets a connection, and every minute while it is visible. Changes start a sync by
 * themselves. Gives a function that ends it.
 */
export function keepInSync(device: Device): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retryMs = FIRST_RETRY_MS;
  let isStopped = false;

  const plan = (everyMs = EVERY_MS) => {
    clearTimeout(timer);
    const { status } = device.getView();
    // Trying again does not help these: the page has to be loaded again.
    if (isStopped || document.visibilityState !== "visible" || status === "closed" || status === "update_needed") return;
    const isBroken = status === "unreachable";
    const wait = isBroken ? retryMs : everyMs;
    retryMs = isBroken ? Math.min(retryMs * 2, EVERY_MS) : FIRST_RETRY_MS;
    timer = setTimeout(() => {
      // With two windows side by side, one asks for both. What is half a minute old may only wait for the other half.
      if (device.isFresh(EVERY_MS / 2)) plan(EVERY_MS / 2);
      else sync();
    }, wait);
  };
  const sync = () => {
    clearTimeout(timer);
    // A database that fails, such as a full disk, must not stop later tries.
    void device.sync().catch(reportError).finally(() => plan());
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") sync();
    else clearTimeout(timer);
  };

  document.addEventListener("visibilitychange", onVisible);
  window.addEventListener("online", sync);
  sync();
  return () => {
    isStopped = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
    window.removeEventListener("online", sync);
  };
}
