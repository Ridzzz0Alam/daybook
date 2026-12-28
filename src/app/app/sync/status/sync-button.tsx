"use client";

import { type ReactNode, Suspense, useState } from "react";
import { MAIN_CONTENT } from "../../shell/app-shell";
import { CloudOffIcon, KeyIcon, UpIcon, UpdateIcon, WarningIcon } from "../../shell/icons";
import { focusRing, sidebarRow } from "../../shell/styles";
import { SyncPanel } from "./sync-panel";
import type { StatusKind } from "./sync-status";
import { useSyncStatus } from "./use-sync-status";

const ICONS: Record<StatusKind, ReactNode> = {
  problems: <WarningIcon />,
  signed_out: <KeyIcon />,
  update: <UpdateIcon />,
  offline: <CloudOffIcon />,
  saving: <UpIcon />,
};

/** The status of sync, if there is something to say, and the panel behind it. The panel stays when all is well again. */
export function SyncButton({ place }: { place: "sidebar" | "bar" }) {
  const status = useSyncStatus();
  const [isOpen, setOpen] = useState(false);

  function close() {
    setOpen(false);
    // The browser gives the focus back to the button. If that is gone by now, the page gets it.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) document.getElementById(MAIN_CONTENT)?.focus();
    });
  }

  const isBad = status !== null && status.kind !== "offline" && status.kind !== "saving";
  const colours = isBad ? "bg-danger-bg text-danger-ink" : "text-ink-secondary hover:bg-surface-hover";
  const shape =
    place === "sidebar"
      ? `${sidebarRow} max-lg:hidden`
      : `ml-auto inline-flex h-11 shrink-0 items-center gap-2 rounded-lg px-3 text-sm lg:hidden ${focusRing}`;
  return (
    <>
      {status ? (
        <button type="button" aria-label={status.label} aria-haspopup="dialog" onClick={() => setOpen(true)} className={`${shape} ${colours}`}>
          {ICONS[status.kind]}
          <span className="whitespace-nowrap tabular-nums">{place === "sidebar" ? status.long : status.short}</span>
        </button>
      ) : null}
      {isOpen ? (
        <Suspense fallback={null}>
          <SyncPanel onClose={close} />
        </Suspense>
      ) : null}
    </>
  );
}
