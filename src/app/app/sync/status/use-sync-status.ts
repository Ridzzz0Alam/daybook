"use client";

import { useEffect, useState } from "react";
import { useDeviceView, useIsOnline } from "../sync-provider";
import { countUnsent, SLOW_MS, type Status, statusOf } from "./sync-status";

/** What there is to say about sync now. Changes become slow by themselves, without anything else happening. */
export function useSyncStatus(): Status | null {
  const view = useDeviceView();
  const isOnline = useIsOnline();
  // The first change that waits. When that is saved, the next one starts anew.
  const first = view?.waiting.find(({ answered }) => !answered)?.change.id ?? null;
  const [slow, setSlow] = useState<string | null>(null);

  useEffect(() => {
    if (first === null || !isOnline) return;
    const timer = setTimeout(() => setSlow(first), SLOW_MS);
    return () => clearTimeout(timer);
  }, [first, isOnline]);

  if (!view) return null;
  // While a long queue is being sent it stays, though its first change is another one every time.
  const isSlow = slow !== null && (slow === first || countUnsent(view) > 0);
  if (slow !== null && first === null) setSlow(null);
  return statusOf(view, { isOnline, isSlow });
}
