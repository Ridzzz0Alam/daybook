"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/modules/auth/client";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100";

export function AppHeader() {
  const pathname = usePathname();
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState(false);
  const homeActive = pathname === "/app";
  const settingsActive = pathname === "/app/settings";

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError(false);
    try {
      const { error: signOutError } = await authClient.signOut();
      if (signOutError) {
        setSigningOut(false);
        setError(true);
        return;
      }
      window.location.replace("/");
    } catch {
      setSigningOut(false);
      setError(true);
    }
  }

  return (
    <>
      <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/app"
            className={`inline-flex h-10 items-center rounded-lg px-1 text-base font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 ${focusRing}`}
          >
            Daybook
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
            <Link
              href="/app"
              aria-current={homeActive ? "page" : undefined}
              className={`inline-flex h-10 items-center whitespace-nowrap rounded-lg px-2 text-sm sm:px-3 ${focusRing} ${
                homeActive
                  ? "bg-zinc-100 font-medium text-zinc-950 dark:bg-zinc-800 dark:text-zinc-50"
                  : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
              }`}
            >
              Home
            </Link>
            <Link
              href="/app/settings"
              aria-current={settingsActive ? "page" : undefined}
              className={`inline-flex h-10 items-center whitespace-nowrap rounded-lg px-2 text-sm sm:px-3 ${focusRing} ${
                settingsActive
                  ? "bg-zinc-100 font-medium text-zinc-950 dark:bg-zinc-800 dark:text-zinc-50"
                  : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
              }`}
            >
              Settings
            </Link>
            <span aria-hidden="true" className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />
            <button
              type="button"
              onClick={handleSignOut}
              aria-disabled={signingOut ? "true" : undefined}
              aria-busy={signingOut ? "true" : undefined}
              className={`inline-flex h-10 items-center whitespace-nowrap rounded-lg px-2 text-sm text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 sm:px-3 ${focusRing} ${
                signingOut ? "cursor-wait opacity-70" : ""
              }`}
            >
              {signingOut ? "Signing out…" : "Sign out"}
            </button>
          </nav>
        </div>
      </header>
      {error ? (
        <div
          role="alert"
          className="border-b border-red-200 bg-red-50 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
        >
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            Could not sign out. Please try again.
          </div>
        </div>
      ) : null}
    </>
  );
}
