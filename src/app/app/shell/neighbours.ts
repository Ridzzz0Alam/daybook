import type { MoveTarget } from "@/lib/db/ordering";

export type Direction = "up" | "down";

/** Where an item goes when it moves one place among `ids`, or `null` if it is already first or last. */
export function stepTarget(ids: string[], id: string, direction: Direction): MoveTarget | null {
  const index = ids.indexOf(id);
  if (index === -1) return null;
  const neighbour = ids[direction === "up" ? index - 1 : index + 1];
  if (!neighbour) return null;
  return { place: direction === "up" ? "before" : "after", id: neighbour };
}
