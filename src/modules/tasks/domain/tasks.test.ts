import { describe, expect, it } from "vitest";
import { notesSchema, prioritySchema, titleSchema } from "./tasks";

describe("titleSchema", () => {
  it("trims, and accepts 1 to 500 characters", () => {
    expect(titleSchema.parse("  Buy milk ")).toBe("Buy milk");
    expect(titleSchema.parse(` ${"x".repeat(500)} `)).toHaveLength(500);
  });

  it.each([["empty", ""], ["only spaces", "  "], ["too long", "x".repeat(501)], ["with a NUL", "a\0b"], ["no text", 1]])(
    "refuses a title that is %s",
    (_what, title) => {
      expect(titleSchema.safeParse(title).success).toBe(false);
    },
  );
});

describe("notesSchema", () => {
  it("keeps spaces and line breaks, and accepts nothing at all", () => {
    expect(notesSchema.parse("  a\n\n b \n")).toBe("  a\n\n b \n");
    expect(notesSchema.parse("")).toBe("");
    expect(notesSchema.parse("x".repeat(20_000))).toHaveLength(20_000);
  });

  it("refuses more than 20,000 characters, and a NUL", () => {
    expect(notesSchema.safeParse("x".repeat(20_001)).success).toBe(false);
    expect(notesSchema.safeParse("a\0b").success).toBe(false);
  });
});

describe("prioritySchema", () => {
  it("accepts 0 to 3 and nothing else", () => {
    expect([0, 1, 2, 3].map((value) => prioritySchema.parse(value))).toEqual([0, 1, 2, 3]);
    for (const value of [-1, 4, 1.5, "1", null]) expect(prioritySchema.safeParse(value).success).toBe(false);
  });
});
