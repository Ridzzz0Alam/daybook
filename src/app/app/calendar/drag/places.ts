import type { Zone } from "./drag-context";
import type { Spot } from "./move";

/* Where things are on the page while a task is dragged. */

export type Point = { x: number; y: number };

/** How far above and below the hours still counts as the hours, so that they can be scrolled there. */
const OUTSIDE = 48;
/** How near to an edge the hours scroll, in pixels, and how fast at the edge itself, in pixels a second. */
const EDGE = 56;
const FASTEST = 700;

const zoneOf = (element: HTMLElement) => element.dataset.drop as Zone;

/** The part of the calendar that a row is in, if tasks can be dragged there. */
export function zoneAround(row: Element): Zone | null {
  const element = row.closest<HTMLElement>("[data-drop]");
  return element && zoneOf(element);
}

const zonesFor = (root: Element, from: Zone) =>
  [...root.querySelectorAll<HTMLElement>("[data-drop]")].filter((element) => ["day", from].includes(zoneOf(element)));

/** What can be seen of the hours. The heads of the days may cover their top. */
function visibleHours(root: Element) {
  const scroller = root.querySelector<HTMLElement>("[data-hours-scroller]");
  if (!scroller) return null;
  const { top, bottom, left, right } = scroller.getBoundingClientRect();
  return { scroller, top: top + (Number.parseFloat(getComputedStyle(scroller).scrollPaddingTop) || 0), bottom, left, right };
}

/** The place at a point for a task from `from`, or `null` where none can go. */
export function spotAt(root: Element, from: Zone, { x, y }: Point): { zone: Zone; spot: Spot } | null {
  for (const element of zonesFor(root, from)) {
    const { left, right, top, bottom } = element.getBoundingClientRect();
    const zone = zoneOf(element);
    const day = element.dataset.day ?? "";
    if (x < left || x >= right) continue;
    if (zone !== "hours") {
      if (y >= top && y < bottom) return { zone, spot: { day, minute: null } };
      continue;
    }
    const hours = visibleHours(root);
    if (!hours || y < hours.top - OUTSIDE || y > hours.bottom + OUTSIDE) continue;
    return { zone, spot: { day, minute: Math.min(Math.max(y, hours.top), hours.bottom) - top } };
  }
  return null;
}

/** Whether a task from this place could go anywhere else. All-day tasks of the day view cannot. */
export const canLeave = (root: Element, from: Zone, day: string): boolean =>
  from === "hours" || zonesFor(root, from).some((element) => element.dataset.day !== day);

/** Scrolls the hours if the pointer moved towards one of their edges and is near it. Says whether they moved. */
export function scrollAtEdge(root: Element, { x, y }: Point, start: Point, seconds: number): boolean {
  const hours = visibleHours(root);
  if (!hours || x < hours.left || x >= hours.right || y < hours.top - OUTSIDE || y > hours.bottom + OUTSIDE) return false;
  const past = y < hours.top + EDGE ? y - hours.top - EDGE : Math.max(0, y - hours.bottom + EDGE);
  if (past * (y - start.y) <= 0) return false;
  const share = Math.min(Math.max(past / EDGE, -1), 1);
  const before = hours.scroller.scrollTop;
  hours.scroller.scrollTop += share * Math.abs(share) * FASTEST * seconds;
  return hours.scroller.scrollTop !== before;
}
