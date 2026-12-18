import { afterEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "./env";

const validDatabaseUrl = "postgresql://user:pass@host.example:5432/daybook";

describe("parseEnv", () => {
  it("returns validated env when all required variables are present", () => {
    const result = parseEnv({ DATABASE_URL: validDatabaseUrl });

    expect(result.DATABASE_URL).toBe(validDatabaseUrl);
  });

  it("accepts the short postgres:// scheme", () => {
    const shortUrl = "postgres://user:pass@host.example:5432/daybook";

    expect(parseEnv({ DATABASE_URL: shortUrl }).DATABASE_URL).toBe(shortUrl);
  });

  it("fails with a clear message naming the missing variable", () => {
    expect(() => parseEnv({})).toThrow("DATABASE_URL is missing");
  });

  it("treats an empty DATABASE_URL as missing", () => {
    expect(() => parseEnv({ DATABASE_URL: "" })).toThrow("DATABASE_URL is missing");
  });

  it("rejects a DATABASE_URL that is not a Postgres connection string", () => {
    expect(() => parseEnv({ DATABASE_URL: "https://example.com" })).toThrow(
      "DATABASE_URL must be a postgres:// or postgresql:// URL",
    );
  });
});

describe("getEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("throws when a required variable is missing", async () => {
    vi.stubEnv("DATABASE_URL", "");
    vi.resetModules();
    const { getEnv: freshGetEnv } = await import("./env");

    expect(() => freshGetEnv()).toThrow("DATABASE_URL is missing");
  });

  it("caches the parsed env", async () => {
    vi.stubEnv("DATABASE_URL", validDatabaseUrl);
    vi.resetModules();
    const { getEnv: freshGetEnv } = await import("./env");

    expect(freshGetEnv()).toBe(freshGetEnv());
  });
});
