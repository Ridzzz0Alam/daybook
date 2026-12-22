import { describe, expect, expectTypeOf, it } from "vitest";
import { findMissingCases, type IsolationCase, type IsolationCases } from "./tenancy";

const service = {
  getTask: async (userId: string, taskId: string) => ({ userId, taskId }),
  deleteTask: async (userId: string, taskId: string) => ({ userId, taskId }),
  pageSize: 50,
};

const anyCase = {} as IsolationCase<unknown>;

describe("findMissingCases", () => {
  it("reports an exported function with no case", () => {
    expect(findMissingCases(service, { getTask: anyCase })).toEqual({ missing: ["deleteTask"], extra: [] });
  });

  it("reports a case that names no exported function", () => {
    expect(findMissingCases(service, { getTask: anyCase, deleteTask: anyCase, getTsk: anyCase })).toEqual({
      missing: [],
      extra: ["getTsk"],
    });
  });

  it("ignores exports that are not functions", () => {
    expect(findMissingCases(service, { getTask: anyCase, deleteTask: anyCase })).toEqual({ missing: [], extra: [] });
  });

  it("treats a case for a value export as extra", () => {
    expect(findMissingCases(service, { getTask: anyCase, deleteTask: anyCase, pageSize: anyCase }).extra).toEqual([
      "pageSize",
    ]);
  });
});

describe("IsolationCases", () => {
  it("needs one case per exported function and none for other exports", () => {
    expectTypeOf<keyof IsolationCases<typeof service>>().toEqualTypeOf<"getTask" | "deleteTask">();
  });
});
