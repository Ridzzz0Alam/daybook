/** A card with the space below it. Every card has the same height, so the place of each is known without measuring. */
export const SLOT = 104;
export const CARD = 96;

/** The bars at the top and bottom of a column, which stay in view. */
export const HEADER = 48;
export const FOOTER = 52;

const COLUMN_GAP = 16;

/** From the left side of a column to that of the next one. Columns are narrower on a very narrow screen. */
export function columnStep(track: HTMLElement): number {
  return (track.querySelector("section")?.offsetWidth ?? 288) + COLUMN_GAP;
}

/** Scrolls a board just far enough to show the card at `index` of a column. */
export function showCard(track: HTMLElement, index: number): void {
  const top = index * SLOT;
  const visible = track.clientHeight - HEADER - FOOTER;
  track.scrollTop = Math.max(Math.min(track.scrollTop, top), top + SLOT - visible);
}

/** Scrolls a board just far enough to show a whole column. */
export function showColumn(track: HTMLElement, index: number): void {
  const step = columnStep(track);
  const left = index * step;
  const right = left + step - COLUMN_GAP;
  track.scrollLeft = Math.max(Math.min(track.scrollLeft, left), right - track.clientWidth);
}
