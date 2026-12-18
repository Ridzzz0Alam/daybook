import * as Sentry from "@sentry/nextjs";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@sentry/nextjs", () => ({
  init: vi.fn(),
  captureRequestError: vi.fn(),
}));

const validDatabaseUrl = "postgresql://user:pass@host.example:5432/daybook";
const dsn = "https://token@errors.example.com/123";

async function freshInstrumentation() {
  vi.resetModules();
  return import("./instrumentation");
}

describe("register (server startup)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(Sentry.init).mockClear();
  });

  it("stops the Node.js server from starting when DATABASE_URL is missing", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("DATABASE_URL", undefined);
    const { register } = await freshInstrumentation();

    await expect(register()).rejects.toThrow("DATABASE_URL is missing");
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it("starts when the env is valid, with error reporting tagged by Vercel environment", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("DATABASE_URL", validDatabaseUrl);
    vi.stubEnv("SENTRY_DSN", dsn);
    vi.stubEnv("VERCEL_ENV", "preview");
    const { register } = await freshInstrumentation();

    await expect(register()).resolves.toBeUndefined();
    expect(Sentry.init).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ dsn, enabled: true, environment: "preview" }),
    );
  });

  it("skips the check outside the Node.js runtime", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    vi.stubEnv("DATABASE_URL", undefined);
    const { register } = await freshInstrumentation();

    await expect(register()).resolves.toBeUndefined();
    expect(Sentry.init).not.toHaveBeenCalled();
  });

  it("reports errors from server components, route handlers and proxies", async () => {
    const { onRequestError } = await freshInstrumentation();

    expect(onRequestError).toBe(Sentry.captureRequestError);
  });
});
