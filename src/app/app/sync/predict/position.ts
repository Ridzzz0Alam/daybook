import { generateKeyBetween } from "fractional-indexing";
import type { MoveTarget } from "@/lib/db/ordering";

/** Something with a place in an order. Those in the trash keep theirs, but a target cannot name them. */
export type Placed = { id: string; position: string; isTrashed: boolean };

/** The key for a place among `others`, as the server finds it (`findPosition`). Nothing if the target is not there. */
export function placeAmong(others: Placed[], target: MoveTarget): string | undefined {
  const nearest = (isNearer: (a: string, b: string) => boolean, from?: string) =>
    others.reduce<string | null>((found, { position }) => {
      if (from !== undefined && !isNearer(from, position)) return found;
      return found === null || isNearer(position, found) ? position : found;
    }, null);
  const lower = (a: string, b: string) => a < b;
  const higher = (a: string, b: string) => a > b;
  if (target.place === "start") return generateKeyBetween(null, nearest(lower));
  if (target.place === "end") return generateKeyBetween(nearest(higher), null);
  const key = others.find(({ id, isTrashed }) => id === target.id && !isTrashed)?.position;
  if (key === undefined) return undefined;
  return target.place === "after" ? generateKeyBetween(key, nearest(lower, key)) : generateKeyBetween(nearest(higher, key), key);
}
