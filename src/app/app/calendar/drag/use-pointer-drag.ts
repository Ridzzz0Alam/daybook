import { type RefObject, useEffect, useEffectEvent } from "react";
import type { Point } from "./places";

/**
 * How long a finger holds a task before it moves. The human tried this on a phone: with the 120 ms of lists, scrolling
 * sometimes took a task along, because the hours are full of them.
 */
const HOLD_MS = 250;
/** How far a finger may move while it holds. Any further, and it scrolls. */
const HOLD_SLOP = 8;
/** How far a mouse moves before it drags, so that a click still opens the task. */
const MOUSE_SLOP = 5;

/** These have a use of their own. */
const CONTROLS = "label, [aria-haspopup], [role=menu]";

type Handlers = {
  /** Whether this row can be dragged. */
  onStart: (row: HTMLElement, at: Point) => boolean;
  onMove: (at: Point) => void;
  onEnd: (isDropped: boolean) => void;
};

/**
 * Drags the rows (`[data-row]`) in `root` by mouse or finger. The place always comes from pointer events: browsers hold
 * back the first `touchmove` events, for about as far as one step of 15 minutes.
 */
export function usePointerDrag(root: RefObject<HTMLElement | null>, handlers: Handlers): void {
  const onStart = useEffectEvent(handlers.onStart);
  const onMove = useEffectEvent(handlers.onMove);
  const onEnd = useEffectEvent(handlers.onEnd);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const listening = new AbortController();
    const { signal } = listening;
    let waiting: { row: HTMLElement; at: Point; timer?: number } | null = null;
    let isDragging = false;
    /** Until the click that may follow is over, which would open the task. */
    let hasDragged = false;
    let isTouch = false;

    function stopWaiting() {
      window.clearTimeout(waiting?.timer);
      waiting = null;
    }
    function start() {
      if (!waiting) return;
      const { row, at } = waiting;
      stopWaiting();
      isDragging = onStart(row, at);
      hasDragged = isDragging;
      if (isDragging && isTouch) navigator.vibrate?.(15);
    }
    function end(isDropped: boolean) {
      stopWaiting();
      if (!isDragging) return;
      isDragging = false;
      onEnd(isDropped);
    }

    element.addEventListener(
      "pointerdown",
      (event) => {
        // A second finger puts the task back.
        if (!event.isPrimary) return end(false);
        hasDragged = false;
        isTouch = event.pointerType === "touch";
        stopWaiting();
        const target = event.target as Element;
        const row = target.closest<HTMLElement>("[data-row]");
        if (!row || event.button !== 0 || target.closest(CONTROLS)) return;
        waiting = { row, at: { x: event.clientX, y: event.clientY } };
        if (isTouch) waiting.timer = window.setTimeout(start, HOLD_MS);
      },
      { signal },
    );
    window.addEventListener(
      "pointermove",
      (event) => {
        if (!event.isPrimary) return;
        // It was let go where the browser did not tell.
        if (!isTouch && event.buttons === 0) return end(false);
        const at = { x: event.clientX, y: event.clientY };
        if (waiting) {
          const moved = Math.hypot(at.x - waiting.at.x, at.y - waiting.at.y);
          if (isTouch && moved > HOLD_SLOP) stopWaiting();
          else if (!isTouch && moved > MOUSE_SLOP) start();
        }
        if (isDragging) onMove(at);
      },
      { signal },
    );
    window.addEventListener(
      "pointerup",
      (event) => {
        if (!event.isPrimary) return;
        end(true);
        // The click comes before this. There is none if the pointer was let go elsewhere.
        if (!isTouch) window.setTimeout(() => (hasDragged = false));
      },
      { signal },
    );
    window.addEventListener("pointercancel", () => end(false), { signal });
    window.addEventListener("blur", () => end(false), { signal });
    window.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape" || !isDragging) return;
        // It would close the task detail too.
        event.preventDefault();
        event.stopPropagation();
        end(false);
      },
      { capture: true, signal },
    );

    // Not passive, or the browser would scroll under the finger.
    const hold = { passive: false, signal };
    element.addEventListener("touchmove", (event) => void (isDragging && event.cancelable && event.preventDefault()), hold);
    element.addEventListener("touchend", (event) => void (hasDragged && event.cancelable && event.preventDefault()), hold);
    element.addEventListener("contextmenu", (event) => void (isTouch && (waiting || isDragging) && event.preventDefault()), { signal });
    element.addEventListener(
      "click",
      (event) => {
        // One from the keyboard is always meant.
        if (hasDragged && event.detail > 0) event.stopPropagation();
        hasDragged = false;
      },
      { capture: true, signal },
    );

    return () => {
      listening.abort();
      stopWaiting();
    };
  }, [root]);
}
