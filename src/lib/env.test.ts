import { afterEach, describe, expect, it, vi } from "vitest";
import { parseAuthEnv, parseEnv } from "./env";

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

  it("keeps SENTRY_DSN when it is a URL", () => {
    const dsn = "https://token@errors.example.com/123";

    expect(parseEnv({ DATABASE_URL: validDatabaseUrl, SENTRY_DSN: dsn }).SENTRY_DSN).toBe(dsn);
  });

  it("treats a missing or empty SENTRY_DSN as not set, since error reporting is optional", () => {
    expect(parseEnv({ DATABASE_URL: validDatabaseUrl }).SENTRY_DSN).toBeUndefined();
    expect(parseEnv({ DATABASE_URL: validDatabaseUrl, SENTRY_DSN: "" }).SENTRY_DSN).toBeUndefined();
  });

  it("rejects a SENTRY_DSN that is not a URL", () => {
    expect(() => parseEnv({ DATABASE_URL: validDatabaseUrl, SENTRY_DSN: "not a url" })).toThrow(
      "SENTRY_DSN must be a URL",
    );
  });
});

describe("parseAuthEnv", () => {
  const local = {
    BETTER_AUTH_SECRET: "a".repeat(32),
    BETTER_AUTH_URL: "http://localhost:3000",
    GOOGLE_CLIENT_ID: "client-id",
    GOOGLE_CLIENT_SECRET: "client-secret",
  };

  const proxySecret = "p".repeat(32);
  const production = { ...local, VERCEL_ENV: "production", OAUTH_PROXY_SECRET: proxySecret };
  const preview = {
    ...local,
    BETTER_AUTH_URL: undefined,
    VERCEL_ENV: "preview",
    OAUTH_PROXY_SECRET: proxySecret,
    VERCEL_URL: "daybook-abc123-scope.vercel.app",
    VERCEL_BRANCH_URL: "daybook-git-topic-scope.vercel.app",
    VERCEL_PROJECT_PRODUCTION_URL: "daybook.example.test",
  };

  it.each([undefined, "", "development"])("reads the local variables when VERCEL_ENV is %j", (vercelEnv) => {
    expect(parseAuthEnv({ ...local, VERCEL_ENV: vercelEnv })).toEqual({ ...local, deployment: "local" });
  });

  it("leaves the proxy secret out locally, even when it is set", () => {
    expect(parseAuthEnv({ ...local, OAUTH_PROXY_SECRET: proxySecret })).not.toHaveProperty("OAUTH_PROXY_SECRET");
  });

  it("reads the production variables", () => {
    expect(parseAuthEnv(production)).toEqual({
      ...local,
      OAUTH_PROXY_SECRET: proxySecret,
      deployment: "production",
    });
  });

  it.each([production, preview])("requires OAUTH_PROXY_SECRET of at least 32 characters on $VERCEL_ENV", (env) => {
    for (const missing of [undefined, ""]) {
      expect(() => parseAuthEnv({ ...env, OAUTH_PROXY_SECRET: missing })).toThrow("OAUTH_PROXY_SECRET is missing");
    }
    expect(() => parseAuthEnv({ ...env, OAUTH_PROXY_SECRET: "p".repeat(31) })).toThrow(
      "OAUTH_PROXY_SECRET must be at least 32 characters",
    );
  });

  it.each(["VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"])("requires %s on a preview", (name) => {
    expect(() => parseAuthEnv({ ...preview, [name]: undefined })).toThrow(`${name} is missing`);
  });

  it.each(["VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"])(
    "refuses a URL or a wildcard as %s",
    (name) => {
      for (const value of ["https://daybook.example.test", "*.vercel.app"]) {
        expect(() => parseAuthEnv({ ...preview, [name]: value })).toThrow(`${name} must be a host name`);
      }
    },
  );

  it.each([undefined, ""])("accepts a preview without a branch URL (%j)", (branchUrl) => {
    expect(parseAuthEnv({ ...preview, VERCEL_BRANCH_URL: branchUrl })).toMatchObject({
      deployment: "preview",
      VERCEL_BRANCH_URL: undefined,
    });
  });

  it("does not need the database or Sentry variables", () => {
    expect(() => parseAuthEnv(local)).not.toThrow();
  });

  it("requires BETTER_AUTH_SECRET of at least 32 characters", () => {
    expect(() => parseAuthEnv({ ...local, BETTER_AUTH_SECRET: undefined })).toThrow(
      "BETTER_AUTH_SECRET is missing",
    );
    expect(() => parseAuthEnv({ ...local, BETTER_AUTH_SECRET: "" })).toThrow("BETTER_AUTH_SECRET is missing");
    expect(() => parseAuthEnv({ ...local, BETTER_AUTH_SECRET: "a".repeat(31) })).toThrow(
      "BETTER_AUTH_SECRET must be at least 32 characters",
    );
  });

  it("requires both Google client values", () => {
    expect(() => parseAuthEnv({ ...local, GOOGLE_CLIENT_ID: "" })).toThrow("GOOGLE_CLIENT_ID is missing");
    expect(() => parseAuthEnv({ ...local, GOOGLE_CLIENT_SECRET: undefined })).toThrow(
      "GOOGLE_CLIENT_SECRET is missing",
    );
  });

  it.each([undefined, "development", "production"])(
    "requires BETTER_AUTH_URL when VERCEL_ENV is %s",
    (vercelEnv) => {
      expect(() => parseAuthEnv({ ...local, VERCEL_ENV: vercelEnv, BETTER_AUTH_URL: "" })).toThrow(
        "BETTER_AUTH_URL is missing",
      );
    },
  );

  it("never uses BETTER_AUTH_URL on a preview, since the base URL is the request host", () => {
    const env = parseAuthEnv({ ...preview, BETTER_AUTH_URL: "https://daybook.example.test" });

    expect(env).not.toHaveProperty("BETTER_AUTH_URL");
  });

  it.each(["localhost", "ftp://localhost:3000"])("rejects a BETTER_AUTH_URL of %s", (url) => {
    expect(() => parseAuthEnv({ ...local, BETTER_AUTH_URL: url })).toThrow(
      "BETTER_AUTH_URL must be an http:// or https:// URL",
    );
  });

  it("accepts an https BETTER_AUTH_URL", () => {
    const url = "https://daybook.example.test";

    expect(parseAuthEnv({ ...local, BETTER_AUTH_URL: url })).toMatchObject({ BETTER_AUTH_URL: url });
  });

  it("never puts a secret value in its error message", () => {
    const secret = "s".repeat(31);

    for (const name of ["BETTER_AUTH_SECRET", "OAUTH_PROXY_SECRET"]) {
      expect(() => parseAuthEnv({ ...production, [name]: secret })).toThrow(
        expect.objectContaining({ message: expect.not.stringContaining(secret) }),
      );
    }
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
