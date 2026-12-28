/** As in `scripts/service-worker/worker.js`. */
const PREFIX = "daybook-files-";

/** Keeps the files of the app on the device, so that Daybook opens without a connection. Only a build has them, not the dev server. */
export function registerWorker(): void {
  const build = process.env.NEXT_PUBLIC_BUILD_ID;
  if (!build || process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  // Held as long as this page is open: a newer worker keeps the files of this build until then.
  void navigator.locks.request(PREFIX + build, { mode: "shared" }, () => new Promise(() => {})).catch(() => {});
  // It can fail for reasons that are no error, such as a private window. Then Daybook does not open offline.
  void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  // Installed apps get it without a question. In a tab, Firefox would ask the user.
  if (window.matchMedia("(display-mode: standalone)").matches) void navigator.storage?.persist?.().catch(() => {});
}
