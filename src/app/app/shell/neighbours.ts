import type { MoveTarget } from "@/lib/db/ordering";

/** A place next to another item. */
export type NeighbourTarget = Extract<MoveTarget, { id: string }>;

export type Direction = "up" | "down";

/** Where an item goes when it moves one place among `ids`, or `null` if it is already first or last. */
export function stepTarget(ids: string[], id: string, direction: Direction): NeighbourTarget | null {
  const index = ids.indexOf(id);
  if (index === -1) return null;
  const neighbour = ids[direction === "up" ? index - 1 : index + 1];
  if (!neighbour) return null;
  return { place: direction === "up" ? "before" : "after", id: neighbour };
}

/** Where an item goes when it is dropped at `index` of the new order, or `null` if nothing changes. */
export function dropTarget(ids: string[], id: string, index: number): NeighbourTarget | null {
  const from = ids.indexOf(id);
  if (from === -1 || from === index) return null;
  return insertTarget(
    ids.filter((other) => other !== id),
    index,
  );
}

/** Where an item from elsewhere goes when it is dropped at `index` among `ids`, or `null` if there are none. */
export function insertTarget(ids: string[], index: number): NeighbourTarget | null {
  const above = ids[index - 1];
  if (above) return { place: "after", id: above };
  const [first] = ids;
  return first ? { place: "before", id: first } : null;
}
