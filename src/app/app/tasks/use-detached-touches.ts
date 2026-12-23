import type { SensorAPI } from "@hello-pangea/dnd";
import { useEffect } from "react";

/**
 * Touch events go to the element where the touch began, also after it left the page. In a virtual list that happens
 * at once, because a copy of the row is dragged. The library listens on `window`, which such events do not reach, so
 * this passes them on.
 */
export function useDetachedTouches(api: SensorAPI): void {
  useEffect(() => {
    const listening = new AbortController();
    const { signal } = listening;
    let touching = new AbortController();

    function forward(event: TouchEvent) {
      const target = event.target as Node;
      if (target.isConnected) return;
      const { type, touches, targetTouches, changedTouches } = event;
      const copy = new TouchEvent(type, {
        cancelable: true,
        touches: [...touches],
        targetTouches: [...targetTouches],
        changedTouches: [...changedTouches],
      });
      window.dispatchEvent(copy);
      if (copy.defaultPrevented && event.cancelable) event.preventDefault();
    }

    function handleStart(event: TouchEvent) {
      touching.abort();
      if (!event.target || !api.findClosestDraggableId(event)) return;
      touching = new AbortController();
      const options = { passive: false, signal: touching.signal };
      for (const name of ["touchmove", "touchend", "touchcancel"] as const) {
        (event.target as HTMLElement).addEventListener(name, forward, options);
      }
    }

    window.addEventListener("touchstart", handleStart, { capture: true, passive: true, signal });
    return () => {
      listening.abort();
      touching.abort();
    };
  }, [api]);
}
