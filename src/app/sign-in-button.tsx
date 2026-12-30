"use client";

import { Google_Sans } from "next/font/google";
import { useEffect, useState } from "react";
import { authClient } from "@/modules/auth/client";
import { finishLeaving } from "./app/sync/account/account";
import { dropProfile } from "./app/sync/offline/profile";
import { GoogleGLogo } from "./google-g-logo";

// Google's branding rules ask for this font on the button; loaded here so no other page preloads it.
const googleSans = Google_Sans({
  weight: "500",
  subsets: ["latin"],
  fallback: ["system-ui", "sans-serif"],
  // Next.js has no metrics for this font, and warns during the build without this.
  adjustFontFallback: false,
});

const CLIENT_ERROR_MESSAGE = "Could not start Google sign-in. Please try again.";

export function SignInButton({ serverError }: { serverError: string | null }) {
  const [busy, setBusy] = useState(false);
  // Starts with the callback's error; a retry clears it.
  const [error, setError] = useState(serverError);

  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        setBusy(false);
        setError(null);
      }
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  async function handleSignIn() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      // This page may be older than a sign-out that was interrupted. That one must not end the session that begins now.
      await finishLeaving(null).catch(reportError);
      const { error: signInError } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/app",
        // Absolute: a preview's sign-in fails on production's callback, where "/" is production's landing.
        errorCallbackURL: `${window.location.origin}/`,
      });
      if (signInError) {
        setBusy(false);
        setError(CLIENT_ERROR_MESSAGE);
        return;
      }
      // On to Google. If the server is slow when they come back, the frame must not show the tasks of whoever was here before.
      dropProfile();
    } catch {
      setBusy(false);
      setError(CLIENT_ERROR_MESSAGE);
    }
  }

  return (
    <div className="mt-6">
      {error ? (
        <p
          role="alert"
          className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
        >
          {error}
        </p>
      ) : null}
      <button
        type="button"
        onClick={handleSignIn}
        aria-disabled={busy ? "true" : undefined}
        aria-busy={busy ? "true" : undefined}
        className={`${googleSans.className} flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-[#747775] bg-[#ffffff] px-3 text-sm font-medium text-[#1f1f1f] hover:bg-[#f8f9fa] active:bg-[#eeeeee] dark:border-[#8e918f] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#1f2022] dark:active:bg-[#2a2b2e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${busy ? "cursor-wait opacity-70" : ""}`}
      >
        {busy ? (
          <span
            aria-hidden="true"
            className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
          />
        ) : (
          <GoogleGLogo />
        )}
        <span>{busy ? "Signing in…" : "Continue with Google"}</span>
      </button>
    </div>
  );
}
