import { describe, expect, it } from "vitest";
import { mergePage } from "./trash";

const row = (id: string, time: number) => ({ id, deletedAt: new Date(time) });

describe("mergePage", () => {
  it("puts lists and tasks in one order: the latest first, then id", () => {
    const { rows, next } = mergePage([row("b", 3), row("d", 1)], [row("c", 4), row("a", 3)], 10);
    expect(rows.map(({ id }) => id).join("")).toBe("cabd");
    expect(next).toBeNull();
  });

  it("cuts at the page size and says after which item the next page starts", () => {
    const { rows, next } = mergePage([row("b", 3)], [row("a", 3), row("c", 2)], 2);
    expect(rows.map(({ id }) => id).join("")).toBe("ab");
    expect(next).toEqual(row("b", 3));
  });

  it("has no next page when everything just fits, or when there is nothing", () => {
    expect(mergePage([row("a", 1)], [row("b", 1)], 2).next).toBeNull();
    expect(mergePage([], [], 2)).toEqual({ rows: [], next: null });
  });
});
