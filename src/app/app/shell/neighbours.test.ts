import { describe, expect, it } from "vitest";
import { dropTarget, insertTarget, stepTarget } from "./neighbours";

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

it("insertTarget names the neighbour of something new, and nothing when there are no others", () => {
  expect(insertTarget(["a", "b"], 0)).toEqual({ place: "before", id: "a" });
  expect(insertTarget(["a", "b"], 2)).toEqual({ place: "after", id: "b" });
  expect(insertTarget([], 0)).toBeNull();
});

describe("dropTarget", () => {
  const ids = ["a", "b", "c"];

  it.each([
    ["b", 0, { place: "before", id: "a" }],
    ["a", 1, { place: "after", id: "b" }],
    ["a", 2, { place: "after", id: "c" }],
    ["c", 1, { place: "after", id: "a" }],
  ] as const)("names the new neighbour of %s at index %i", (id, index, target) => {
    expect(dropTarget(ids, id, index)).toEqual(target);
  });

  it("gives nothing for the same place, or for an unknown or only id", () => {
    expect(dropTarget(ids, "b", 1)).toBeNull();
    expect(dropTarget(ids, "x", 1)).toBeNull();
    expect(dropTarget(["a"], "a", 0)).toBeNull();
  });
});
