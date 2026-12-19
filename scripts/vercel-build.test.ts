import { describe, expect, it } from "vitest";
import { buildSteps, shouldMigrate } from "./vercel-build.mjs";

describe("shouldMigrate", () => {
  it("migrates production builds", () => {
    expect(shouldMigrate({ VERCEL_ENV: "production" })).toBe(true);
  });

  it.each([["preview"], ["development"], ["Production"], [""]])("does not migrate when VERCEL_ENV is %j", (value) => {
    expect(shouldMigrate({ VERCEL_ENV: value })).toBe(false);
  });

  it("does not migrate when VERCEL_ENV is unset (local and CI builds)", () => {
    expect(shouldMigrate({})).toBe(false);
  });
});

describe("buildSteps", () => {
  it("runs the migration before the build in production", () => {
    expect(buildSteps({ VERCEL_ENV: "production" })).toEqual(["db:migrate", "build"]);
  });

  it("only builds everywhere else", () => {
    expect(buildSteps({ VERCEL_ENV: "preview" })).toEqual(["build"]);
    expect(buildSteps({})).toEqual(["build"]);
  });
});
