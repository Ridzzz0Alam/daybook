import { afterEach, describe, expect, it, vi } from "vitest";

const validDatabaseUrl = "postgresql://user:pass@host.example:5432/daybook";

async function freshRegister() {
  vi.resetModules();
  const { register } = await import("./instrumentation");
  return register;
}

describe("register (server startup)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stops the Node.js server from starting when DATABASE_URL is missing", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("DATABASE_URL", undefined);
    const register = await freshRegister();

    await expect(register()).rejects.toThrow("DATABASE_URL is missing");
  });

  it("starts when the env is valid", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("DATABASE_URL", validDatabaseUrl);
    const register = await freshRegister();

    await expect(register()).resolves.toBeUndefined();
  });

  it("skips the check outside the Node.js runtime", async () => {
    vi.stubEnv("NEXT_RUNTIME", "edge");
    vi.stubEnv("DATABASE_URL", undefined);
    const register = await freshRegister();

    await expect(register()).resolves.toBeUndefined();
  });
});
