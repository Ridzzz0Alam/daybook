import { type RefObject, useEffect, useState } from "react";
import { COLUMN_GAP, COLUMN_WIDTH } from "./geometry";

const STEP = COLUMN_WIDTH + COLUMN_GAP;

/**
 * Which columns are in view, and one more on each side. Only those have cards in the page, which keeps a board with many
 * columns under 200 of them.
 */
export function useShownColumns(track: RefObject<HTMLElement | null>): (index: number) => boolean {
  // For the HTML from the server, which cannot know the width of the window.
  const [first, setFirst] = useState(-1);
  const [last, setLast] = useState(4);

  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const measure = () => {
      setFirst(Math.floor(element.scrollLeft / STEP) - 1);
      setLast(Math.floor((element.scrollLeft + element.clientWidth) / STEP) + 1);
    };
    const resizing = new ResizeObserver(measure);
    resizing.observe(element);
    element.addEventListener("scroll", measure, { passive: true });
    return () => {
      resizing.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, [track]);

  return (index) => index >= first && index <= last;
}
