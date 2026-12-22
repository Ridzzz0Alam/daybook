import { describe, expect, it } from "vitest";
import { stepTarget } from "./neighbours";

describe("stepTarget", () => {
  const ids = ["a", "b", "c"];

  it("names the neighbour to pass", () => {
    expect(stepTarget(ids, "b", "up")).toEqual({ place: "before", id: "a" });
    expect(stepTarget(ids, "b", "down")).toEqual({ place: "after", id: "c" });
  });

  it("gives nothing at the ends, or for an unknown id", () => {
    expect(stepTarget(ids, "a", "up")).toBeNull();
    expect(stepTarget(ids, "c", "down")).toBeNull();
    expect(stepTarget(ids, "x", "down")).toBeNull();
  });
});
