"use client";

import { useState } from "react";
import { authClient } from "@/modules/auth/client";
import { busyStyle, sidebarRow } from "./styles";

export function SignOutButton() {
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState(false);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError(false);
    try {
      const { error: signOutError } = await authClient.signOut();
      if (!signOutError) {
        window.location.replace("/");
        return;
      }
    } catch {
      // The same message as for an answer that says it failed.
    }
    setSigningOut(false);
    setError(true);
  }

  return (
    <>
      {error ? (
        <p role="alert" className="my-1 rounded-lg bg-danger-bg px-3 py-2 text-sm text-danger-ink">
          Could not sign out. Please try again.
        </p>
      ) : null}
      <button
        type="button"
        onClick={handleSignOut}
        aria-disabled={signingOut ? "true" : undefined}
        aria-busy={signingOut ? "true" : undefined}
        className={`${sidebarRow} hover:bg-surface-hover ${busyStyle}`}
      >
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </>
  );
}
