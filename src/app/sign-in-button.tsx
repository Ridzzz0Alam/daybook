"use client";

import { useEffect, useState } from "react";
import { authClient } from "@/modules/auth/client";
import { GoogleGLogo } from "./google-g-logo";

const CLIENT_ERROR_MESSAGE = "Could not start Google sign-in. Please try again.";

export function SignInButton({ serverError }: { serverError: string | null }) {
  const [busy, setBusy] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);

  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        setBusy(false);
        setClientError(null);
      }
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  async function handleSignIn() {
    if (busy) return;
    setBusy(true);
    setClientError(null);
    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/app",
        errorCallbackURL: "/",
      });
      if (error) {
        setBusy(false);
        setClientError(CLIENT_ERROR_MESSAGE);
      }
    } catch {
      setBusy(false);
      setClientError(CLIENT_ERROR_MESSAGE);
    }
  }

  const error = clientError ?? serverError;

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
        className={`font-google-sans flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-[#747775] bg-[#ffffff] px-3 text-sm font-medium text-[#1f1f1f] hover:bg-[#f8f9fa] active:bg-[#eeeeee] dark:border-[#8e918f] dark:bg-[#131314] dark:text-[#e3e3e3] dark:hover:bg-[#1f2022] dark:active:bg-[#2a2b2e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100 ${busy ? "cursor-wait opacity-70" : ""}`}
      >
        {busy ? (
          <span
            aria-hidden="true"
            className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
          />
        ) : (
          <GoogleGLogo />
        )}
        <span>{busy ? "Signing in…" : "Continue with Google"}</span>
      </button>
    </div>
  );
}
