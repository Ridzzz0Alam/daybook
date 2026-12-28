"use client";

import { useLacksConnection } from "../sync/sync-provider";
import { AppLink } from "./app-link";
import { focusRing } from "./styles";

/** The page for something that is gone. Offline it may also be too new for this device. */
export function NotHere({ what }: { what: "list" | "tag" | "page" }) {
  const lacksConnection = useLacksConnection();
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <h1 className="text-xl font-semibold tracking-tight">This {what} is no longer available.</h1>
      {lacksConnection ? <p className="mt-2 text-sm text-ink-secondary">It may be new. Try again when you are online.</p> : null}
      <AppLink href="/app" className={`mt-4 inline-flex text-sm font-medium underline underline-offset-4 ${focusRing}`}>
        Go to your Inbox
      </AppLink>
    </div>
  );
}
