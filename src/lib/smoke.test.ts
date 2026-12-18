import { describe, expect, it } from "vitest";
import { smokeAdd } from "@/lib/smoke";

describe("test runner smoke", () => {
  it("resolves @/* path alias and executes assertions", () => {
    expect(smokeAdd(2, 3)).toBe(5);
  });
});
