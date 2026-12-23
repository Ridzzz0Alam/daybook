import { describe, expect, it } from "vitest";
import { tagNameSchema } from "./tags";

describe("tagNameSchema", () => {
  it.each([
    ["home", "home"],
    ["  Deep work\n", "Deep work"],
    ["#home", "home"],
    [" # home ", "home"],
    ["##home", "home"],
    ["C#", "C#"],
    ["日本語 ✅", "日本語 ✅"],
    ["x".repeat(50), "x".repeat(50)],
    [`#${"x".repeat(50)}`, "x".repeat(50)],
  ])("accepts %j", (input, name) => {
    expect(tagNameSchema.parse(input)).toBe(name);
  });

  it.each([[""], ["  "], ["#"], [" # "], ["##"], ["x".repeat(51)], ["a\0b"], [null], [undefined], [7]])(
    "rejects %j",
    (input) => {
      expect(tagNameSchema.safeParse(input).success).toBe(false);
    },
  );
});
