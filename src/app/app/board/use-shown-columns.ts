import { type RefObject, useEffect, useState } from "react";
import { columnStep } from "./geometry";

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
    // Read only when the size changes: reading them on each scroll would make the browser lay out the page again.
    let step = 1;
    let width = 0;
    const update = () => {
      setFirst(Math.floor(element.scrollLeft / step) - 1);
      setLast(Math.floor((element.scrollLeft + width) / step) + 1);
    };
    const resizing = new ResizeObserver(() => {
      step = columnStep(element);
      width = element.clientWidth;
      update();
    });
    resizing.observe(element);
    element.addEventListener("scroll", update, { passive: true });
    return () => {
      resizing.disconnect();
      element.removeEventListener("scroll", update);
    };
  }, [track]);

  return (index) => index >= first && index <= last;
}
