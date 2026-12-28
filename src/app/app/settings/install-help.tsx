"use client";

import { useSyncExternalStore } from "react";

type Where = "installed" | "ios" | "other";

const subscribe = () => () => {};

/** An iPad says that it is a Mac, but no Mac has a touch screen. */
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes("Macintosh") && navigator.maxTouchPoints > 1);

function whereAreWe(): Where {
  if (window.matchMedia("(display-mode: standalone)").matches) return "installed";
  return isIos() ? "ios" : "other";
}

/** How to install Daybook as an app. On iOS nothing offers it, and there it matters most. */
export function InstallHelp() {
  const where = useSyncExternalStore(subscribe, whereAreWe, () => "other" as const);
  if (where === "installed") return null;
  return (
    <section aria-labelledby="install-daybook" className="mt-6 rounded-xl border border-border-hairline bg-surface-card p-6 sm:p-8">
      <h2 id="install-daybook" className="text-sm font-medium">
        Install Daybook
      </h2>
      {where === "ios" ? (
        <>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-ink-secondary">
            <li>Open Daybook in Safari.</li>
            <li>Tap the Share button.</li>
            <li>Choose “Add to Home Screen”, then “Add”.</li>
          </ol>
          <p className="mt-3 text-sm text-ink-secondary">
            Safari deletes data of websites that you do not visit for a week. An installed app keeps it.
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-ink-secondary">
          Daybook can open in its own window, like an app. Look for “Install” in the address bar or in the menu of your browser.
        </p>
      )}
    </section>
  );
}
