import type { SensorAPI, SnapDragActions } from "@hello-pangea/dnd";
import { useEffect } from "react";

/** Would scroll the page or leave the handle in the middle of a drag. */
const BLOCKED_KEYS = new Set(["Tab", "PageUp", "PageDown", "Home", "End"]);

/** Any of these ends a drag by keyboard. */
const CANCELLING_EVENTS = ["mousedown", "touchstart", "click", "wheel", "resize"] as const;

/**
 * Dragging by keyboard: Space picks up, the arrow keys move, Space or Enter drops, Escape cancels. Left and right
 * go to another column, and do nothing in a list. The library's own sensor does not drop on Enter.
 */
export function useKeySensor(api: SensorAPI): void {
  useEffect(() => {
    let drag: SnapDragActions | null = null;
    const listening = new AbortController();
    const { signal } = listening;

    /** Forgets the drag before it ends, because ending it can call this again. */
    const end = (how: "drop" | "cancel") => {
      const ending = drag;
      drag = null;
      ending?.[how]();
    };

    function lift(event: KeyboardEvent) {
      if (event.key !== " " || event.repeat || event.defaultPrevented) return;
      const id = api.findClosestDraggableId(event);
      const lock = id ? api.tryGetLock(id, () => (drag = null), { sourceEvent: event }) : null;
      if (!lock) return;
      event.preventDefault();
      drag = lock.snapLift();
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (!drag) return lift(event);
      if (event.key === "ArrowUp") drag.moveUp();
      else if (event.key === "ArrowDown") drag.moveDown();
      else if (event.key === "ArrowLeft") drag.moveLeft();
      else if (event.key === "ArrowRight") drag.moveRight();
      else if (event.key === "Escape") end("cancel");
      else if (event.key === " " || event.key === "Enter") {
        // Holding Space down must not drop at once what it picked up.
        if (!event.repeat) end("drop");
      } else if (!BLOCKED_KEYS.has(event.key)) return;
      event.preventDefault();
    }

    window.addEventListener("keydown", handleKeyDown, { capture: true, signal });
    for (const name of CANCELLING_EVENTS) {
      window.addEventListener(name, () => end("cancel"), { capture: true, passive: true, signal });
    }
    document.addEventListener("visibilitychange", () => end("cancel"), { signal });
    return () => listening.abort();
  }, [api]);
}
