import { type RefObject, useEffect, useEffectEvent } from "react";

const EDGE = 64;
const PIXELS_PER_FRAME = 14;

/**
 * Scrolls a board sideways while a card is held at its left or right edge. The library does so only while the middle of
 * the card is over the board, but cards are held by their left side, so at the right edge the middle is outside.
 */
export function useEdgeScroll(track: RefObject<HTMLElement | null>, isDragging: boolean, isOutside: boolean): void {
  const step = useEffectEvent((x: number) => {
    const box = track.current?.getBoundingClientRect();
    if (!box || !isOutside) return;
    if (x > box.right - EDGE) track.current?.scrollBy(PIXELS_PER_FRAME, 0);
    else if (x < box.left + EDGE) track.current?.scrollBy(-PIXELS_PER_FRAME, 0);
  });

  useEffect(() => {
    if (!isDragging) return;
    const listening = new AbortController();
    const options = { capture: true, passive: true, signal: listening.signal };
    let x: number | undefined;
    window.addEventListener("mousemove", (event) => (x = event.clientX), options);
    window.addEventListener("touchmove", (event) => (x = event.touches[0]?.clientX), options);
    let frame = requestAnimationFrame(function next() {
      if (x !== undefined) step(x);
      frame = requestAnimationFrame(next);
    });
    return () => {
      listening.abort();
      cancelAnimationFrame(frame);
    };
  }, [isDragging]);
}
