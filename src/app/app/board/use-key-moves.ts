import { type RefObject, useEffect, useEffectEvent, useState } from "react";
import { flushSync } from "react-dom";
import { BLOCKED_KEYS, CANCELLING_EVENTS } from "../tasks/rows/use-key-sensor";
import type { BoardColumnData, DropPlace } from "./board-drag";
import { showCard, showColumn } from "./geometry";
import { MOVE_KEYS, type MoveKey, nextPlace, placeOfCard } from "./key-moves";

/** The library puts the id of the card on its handle. */
const HANDLE_ID = "data-rfd-drag-handle-draggable-id";

export type LiftedCard = { id: string; place: DropPlace };

/**
 * Moving cards by keyboard, with the same keys as in a list. The library does not do this on a board: it cannot move a
 * card to a place that is out of view, and loses the card when other cards come into the page after scrolling.
 */
export function useKeyMoves({
  columns,
  track,
  isOff,
  onLift,
  onMove,
  onDrop,
  onCancel,
}: {
  columns: BoardColumnData[];
  track: RefObject<HTMLElement | null>;
  /** While a card is dragged in another way. */
  isOff: boolean;
  onLift: (card: LiftedCard) => void;
  onMove: (card: LiftedCard) => void;
  onDrop: (card: LiftedCard) => void;
  onCancel: (id: string) => void;
}): LiftedCard | null {
  const [lifted, setLifted] = useState<LiftedCard | null>(null);

  /** Scrolls to a card and focuses its handle, which is another element in another column. */
  function show(id: string, place: DropPlace) {
    if (!track.current) return;
    showColumn(track.current, columns.findIndex((column) => column.id === place.columnId));
    showCard(track.current, place.index);
    focusHandle(track.current, id);
  }

  function lift(event: KeyboardEvent) {
    if (event.key !== " " || event.repeat || event.defaultPrevented || isOff || !(event.target instanceof Element)) return;
    const handle = event.target.closest(`[${HANDLE_ID}]`);
    const id = handle && track.current?.contains(handle) ? handle.getAttribute(HANDLE_ID) : null;
    const place = id && placeOfCard(columns, id);
    if (!place) return;
    event.preventDefault();
    setLifted({ id, place });
    onLift({ id, place });
  }

  function move({ id, place }: LiftedCard, key: MoveKey) {
    const next = nextPlace(columns, id, place, key);
    if (next === place) return;
    flushSync(() => setLifted({ id, place: next }));
    show(id, next);
    onMove({ id, place: next });
  }

  function cancel({ id }: LiftedCard, { focus }: { focus: boolean }) {
    flushSync(() => setLifted(null));
    const home = placeOfCard(columns, id);
    if (focus && home) show(id, home);
    onCancel(id);
  }

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!lifted) return lift(event);
    const key = MOVE_KEYS.find((name) => name === event.key);
    if (key) move(lifted, key);
    else if (event.key === "Escape") cancel(lifted, { focus: true });
    else if (event.key === " " || event.key === "Enter") {
      // Holding Space down must not drop at once what it picked up.
      if (!event.repeat) {
        setLifted(null);
        onDrop(lifted);
      }
    } else if (!BLOCKED_KEYS.has(event.key)) return;
    event.preventDefault();
    // Escape must not close the task detail as well.
    event.stopPropagation();
  });
  const handleOther = useEffectEvent(() => {
    if (lifted) cancel(lifted, { focus: false });
  });

  useEffect(() => {
    const listening = new AbortController();
    const { signal } = listening;
    window.addEventListener("keydown", (event) => handleKeyDown(event), { capture: true, signal });
    for (const name of CANCELLING_EVENTS) {
      window.addEventListener(name, () => handleOther(), { capture: true, passive: true, signal });
    }
    document.addEventListener("visibilitychange", () => handleOther(), { signal });
    return () => listening.abort();
  }, []);

  return lifted;
}

/** After scrolling far, the card comes into the page some frames later. */
function focusHandle(track: HTMLElement, id: string, framesLeft = 20): void {
  const handle = track.querySelector<HTMLElement>(`[${HANDLE_ID}="${CSS.escape(id)}"]`);
  if (handle) handle.focus({ preventScroll: true });
  else if (framesLeft > 0) requestAnimationFrame(() => focusHandle(track, id, framesLeft - 1));
}
