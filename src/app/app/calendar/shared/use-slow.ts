"use client";

import { useEffect, useState } from "react";

const SLOW_MS = 400;

/** True once `isOn` has been true for a moment, so that a quick answer shows no message. */
export function useSlow(isOn: boolean): boolean {
  const [isSlow, setSlow] = useState(false);
  useEffect(() => {
    if (!isOn) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [isOn]);
  return isOn && isSlow;
}
