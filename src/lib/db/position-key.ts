import { generateKeyBetween } from "fractional-indexing";
import { z } from "zod";

function isPositionKey(key: string): boolean {
  try {
    generateKeyBetween(key, null);
    return true;
  } catch {
    return false;
  }
}

/** A key that a device made for a place in an order (ADR 0003). */
export const positionKeySchema = z.string().min(1).max(500).refine(isPositionKey);
