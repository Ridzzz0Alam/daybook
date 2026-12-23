/** A card with the space below it. Every card has the same height, so the place of each is known without measuring. */
export const SLOT = 104;
export const CARD = 96;

/** The bars at the top and bottom of a column, which stay in view. */
export const HEADER = 48;
export const FOOTER = 52;

export const COLUMN_WIDTH = 288;
export const COLUMN_GAP = 16;

/** Scrolls a board just far enough to show the card at `index` of a column. */
export function showCard(track: HTMLElement, index: number): void {
  const top = index * SLOT;
  const visible = track.clientHeight - HEADER - FOOTER;
  track.scrollTop = Math.max(Math.min(track.scrollTop, top), top + SLOT - visible);
}

/** Scrolls a board sideways to show a whole column, and a part of the next ones: a card can only be moved to those in view. */
export function showColumn(track: HTMLElement, index: number): void {
  const left = index * (COLUMN_WIDTH + COLUMN_GAP);
  const margin = Math.min(48, Math.max(COLUMN_GAP + 8, (track.clientWidth - COLUMN_WIDTH) / 2));
  track.scrollLeft = Math.max(Math.min(track.scrollLeft, left - margin), left + COLUMN_WIDTH + margin - track.clientWidth);
}
