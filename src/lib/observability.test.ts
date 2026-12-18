import { describe, expect, it } from "vitest";
import { sentryOptions } from "./observability";

const dsn = "https://token@errors.example.com/123";

describe("sentryOptions", () => {
  it("enables reporting and tags the Vercel environment when a DSN is set", () => {
    expect(sentryOptions(dsn, "production")).toEqual({
      dsn,
      enabled: true,
      environment: "production",
      sendDefaultPii: false,
    });
  });

  it("disables reporting when there is no DSN, so local runs and tests send nothing", () => {
    expect(sentryOptions(undefined, undefined)).toMatchObject({ enabled: false });
  });

  it("falls back to 'development' outside Vercel, also when the variable is empty", () => {
    expect(sentryOptions(dsn, undefined).environment).toBe("development");
    expect(sentryOptions(dsn, "").environment).toBe("development");
  });
});
