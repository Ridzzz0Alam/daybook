"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Tailwind's `sm`. */
export const ROOMY = "(min-width: 40rem)";
/** Tailwind's `lg`: from here on the sidebar is always on the page. */
export const WIDE = "(min-width: 64rem)";

/** Whether the window fits this media query. The server and the browser's first render take `onServer`. */
export function useMedia(query: string, onServer: boolean): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", listener);
      return () => media.removeEventListener("change", listener);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => onServer,
  );
}
