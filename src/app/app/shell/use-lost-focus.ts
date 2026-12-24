"use client";

import { useEffect, useEffectEvent, useRef } from "react";

/**
 * For a dialog about `item`, which is open while there is one. It gives the focus back to what opened it. If that is gone,
 * because of what was done in the dialog, `onLost` is called.
 */
export function useLostFocus<Item>(item: Item | null, onLost: ((last: Item) => void) | undefined): void {
  const lastItem = useRef(item);
  const lose = useEffectEvent((last: Item) => onLost?.(last));
  useEffect(() => {
    const last = lastItem.current;
    lastItem.current = item;
    if (last !== null && item === null && document.activeElement === document.body) lose(last);
  }, [item]);
}
