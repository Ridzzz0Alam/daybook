"use client";

import { useEffect } from "react";
import { primaryButton } from "../app/shell/styles";
import { forgetOffline } from "../app/sync/account/account";

/** Offline, and nothing on this device to show. */
export function OfflinePage() {
  // A sign-out may have been interrupted.
  useEffect(() => void forgetOffline().catch(reportError), []);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-surface-canvas px-4 py-12">
      <div className="w-full max-w-sm rounded-xl border border-border-hairline bg-surface-card p-8 shadow-xs">
        <p className="text-2xl font-semibold tracking-tight">Daybook</p>
        <h1 className="mt-4 text-base font-medium">You are offline</h1>
        <p className="mt-2 text-sm leading-6 text-ink-secondary">Connect to the internet and sign in to use Daybook on this device.</p>
        <button type="button" onClick={() => window.location.reload()} className={`${primaryButton} mt-6 w-full`}>
          Try again
        </button>
      </div>
    </main>
  );
}
