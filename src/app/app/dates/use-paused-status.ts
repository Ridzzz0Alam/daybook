"use client";

import { useEffect, useRef, useState } from "react";

const PAUSE_MS = 400;

/**
 * The text of a `role="status"` about a field. A screen reader hears it once, when the typing pauses, and not again while
 * it stays the same.
 */
export function usePausedStatus() {
  const [status, setStatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    status,
    /** For every change of the field. */
    sayAfterPause(message: string) {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setStatus(message), PAUSE_MS);
    },
    say(message: string) {
      clearTimeout(timer.current);
      setStatus(message);
    },
  };
}
