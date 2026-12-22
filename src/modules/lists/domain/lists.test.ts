import { describe, expect, it } from "vitest";
import { nameSchema } from "./lists";

describe("nameSchema", () => {
  it.each([
    ["Groceries", "Groceries"],
    ["  Home  and garden\n", "Home  and garden"],
    ["x", "x"],
    ["日本語 ✅", "日本語 ✅"],
    ["x".repeat(100), "x".repeat(100)],
    [` ${"x".repeat(100)} `, "x".repeat(100)],
  ])("accepts %j", (input, name) => {
    expect(nameSchema.parse(input)).toBe(name);
  });

  it.each([[""], ["   "], ["\n\t"], ["x".repeat(101)], ["a\0b"], [null], [undefined], [7]])("rejects %j", (input) => {
    expect(nameSchema.safeParse(input).success).toBe(false);
  });
});
