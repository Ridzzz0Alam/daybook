import { type RefObject, useEffect, useEffectEvent, useRef, useState } from "react";

export type Task = { id: string; title: string; day: number; start: number; length: number };
/** Where a task would go. `null` is outside, which puts it back. */
export type Place = { day: number; start: number } | null;
export type Drag = { task: Task; place: Place; x: number; y: number };

const STEP = 15;
/** A finger is never quite still while it holds. */
const HOLD_SLOP = 8;
const MOUSE_SLOP = 5;
const EDGE = 56;
/** Pixels in a second at the very edge. */
const FASTEST = 700;
/** How far past the hours still counts as the hours. */
const OUTSIDE = 48;

/** One minute is one pixel. Days are `[data-day]` in the hours, and `[data-strip-day]` above them. */
export function useDrag({
  root,
  scroller,
  tasks,
  holdMs,
  vibrates,
  onDrop,
}: {
  root: RefObject<HTMLElement | null>;
  scroller: RefObject<HTMLElement | null>;
  tasks: Task[];
  holdMs: number;
  vibrates: boolean;
  onDrop: (task: Task, place: Place) => void;
}): Drag | null {
  const [drag, setDrag] = useState<Drag | null>(null);
  const live = useRef<{ task: Task; grab: number; x: number; y: number } | null>(null);

  function placeAt(task: Task, grab: number, x: number, y: number): Place {
    const holds = (box: DOMRect) => x >= box.left && x < box.right;
    for (const each of root.current?.querySelectorAll<HTMLElement>("[data-strip-day]") ?? []) {
      const box = each.getBoundingClientRect();
      if (holds(box) && y >= box.top && y < box.bottom) return { day: Number(each.dataset.stripDay), start: task.start };
    }
    const area = scroller.current?.getBoundingClientRect();
    if (!area || y < area.top - OUTSIDE || y > area.bottom + OUTSIDE) return null;
    for (const each of root.current?.querySelectorAll<HTMLElement>("[data-day]") ?? []) {
      const box = each.getBoundingClientRect();
      if (!holds(box)) continue;
      const start = Math.round((y - box.top - grab) / STEP) * STEP;
      return { day: Number(each.dataset.day), start: Math.min(Math.max(start, 0), 24 * 60 - STEP) };
    }
    return null;
  }

  const show = useEffectEvent(() => {
    const now = live.current;
    if (now) setDrag({ task: now.task, x: now.x, y: now.y, place: placeAt(now.task, now.grab, now.x, now.y) });
  });
  const begin = useEffectEvent((id: string, grab: number, x: number, y: number, isTouch: boolean) => {
    const task = tasks.find((each) => each.id === id);
    if (!task) return;
    live.current = { task, grab, x, y };
    if (isTouch && vibrates) navigator.vibrate?.(15);
    show();
  });
  const end = useEffectEvent((isDropped: boolean) => {
    const now = live.current;
    if (!now) return;
    live.current = null;
    setDrag(null);
    onDrop(now.task, isDropped ? placeAt(now.task, now.grab, now.x, now.y) : null);
  });
  const holdTime = useEffectEvent(() => holdMs);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const listening = new AbortController();
    const { signal } = listening;
    let waiting: { id: string; grab: number; x: number; y: number; timer?: number } | null = null;
    let frame = 0;

    const blockOf = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>("[data-trial-task]") : null;
    const stopWaiting = () => {
      window.clearTimeout(waiting?.timer);
      waiting = null;
    };
    const move = (x: number, y: number) => {
      if (!live.current) return;
      Object.assign(live.current, { x, y });
      show();
    };

    // At its edges, the hours scroll for as long as the pointer is there.
    let last = 0;
    const scrollAtEdge = (time: number) => {
      const [now, hours] = [live.current, scroller.current];
      if (!now || !hours) return;
      const { top, bottom, left, right } = hours.getBoundingClientRect();
      const isInside = now.x >= left && now.x < right && now.y > top - OUTSIDE && now.y < bottom + OUTSIDE;
      const depth = now.y < top + EDGE ? now.y - top - EDGE : now.y > bottom - EDGE ? now.y - bottom + EDGE : 0;
      if (isInside && depth !== 0) {
        const share = Math.max(-1, Math.min(1, depth / EDGE));
        const before = hours.scrollTop;
        hours.scrollTop += share * Math.abs(share) * FASTEST * Math.min((time - last) / 1000, 0.05);
        if (hours.scrollTop !== before) show();
      }
      last = time;
      frame = requestAnimationFrame(scrollAtEdge);
    };
    const start = (isTouch: boolean) => {
      if (!waiting) return;
      const { id, grab, x, y } = waiting;
      stopWaiting();
      begin(id, grab, x, y, isTouch);
      cancelAnimationFrame(frame);
      last = performance.now();
      frame = requestAnimationFrame(scrollAtEdge);
    };
    const wait = (block: HTMLElement, x: number, y: number) => {
      waiting = { id: block.dataset.trialTask ?? "", grab: y - block.getBoundingClientRect().top, x, y };
    };

    element.addEventListener(
      "touchstart",
      (event) => {
        stopWaiting();
        const block = blockOf(event.target);
        const [touch] = event.touches;
        if (event.touches.length > 1) return end(false);
        if (!block || !touch) return;
        wait(block, touch.clientX, touch.clientY);
        if (waiting) waiting.timer = window.setTimeout(() => start(true), holdTime());
      },
      { passive: true, signal },
    );
    // Only keeps the browser from scrolling under the finger. The place comes from `pointermove`: browsers hold back the
    // first `touchmove` events, for about as far as one step of 15 minutes.
    element.addEventListener(
      "touchmove",
      (event) => {
        if (live.current && event.cancelable) event.preventDefault();
      },
      { passive: false, signal },
    );
    element.addEventListener(
      "touchend",
      (event) => {
        stopWaiting();
        // Otherwise a click follows, which would open the task.
        if (live.current && event.cancelable) event.preventDefault();
        end(true);
      },
      { passive: false, signal },
    );
    element.addEventListener("touchcancel", () => {
      stopWaiting();
      end(false);
    }, { signal });
    // A long press must not open the browser's own menu.
    element.addEventListener("contextmenu", (event) => {
      if (blockOf(event.target)) event.preventDefault();
    }, { signal });

    let hasDragged = false;
    element.addEventListener("pointerdown", (event) => {
      hasDragged = false;
      const block = blockOf(event.target);
      if (event.pointerType === "mouse" && event.button === 0 && block) wait(block, event.clientX, event.clientY);
    }, { signal });
    window.addEventListener("pointermove", (event) => {
      if (!event.isPrimary) return;
      const isMouse = event.pointerType === "mouse";
      if (waiting && Math.hypot(event.clientX - waiting.x, event.clientY - waiting.y) > (isMouse ? MOUSE_SLOP : HOLD_SLOP)) {
        // A finger that moves this early scrolls.
        if (!isMouse) return stopWaiting();
        hasDragged = true;
        start(false);
      }
      move(event.clientX, event.clientY);
    }, { signal });
    window.addEventListener("pointerup", (event) => {
      if (event.pointerType !== "mouse") return;
      stopWaiting();
      end(true);
    }, { signal });
    element.addEventListener("click", (event) => {
      if (hasDragged) event.stopPropagation();
      hasDragged = false;
    }, { capture: true, signal });
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") end(false);
    }, { signal });

    return () => {
      listening.abort();
      stopWaiting();
      cancelAnimationFrame(frame);
    };
  }, [root, scroller]);

  return drag;
}
