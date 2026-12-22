import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { checkDatabase, healthResponse } from "./health";

describe("checkDatabase", () => {
  let consoleError: MockInstance<typeof console.error>;

  beforeEach(() => {
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleError.mockRestore();
  });

  it("reports ok when the ping resolves, and logs nothing", async () => {
    expect(await checkDatabase(() => Promise.resolve(), 50)).toBe("ok");
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("reports ok even when the ping resolves to the string 'timeout'", async () => {
    expect(await checkDatabase(() => Promise.resolve("timeout"), 50)).toBe("ok");
  });

  it("reports unreachable when the ping rejects, logging only the message", async () => {
    expect(await checkDatabase(() => Promise.reject(new Error("fetch failed")), 50)).toBe("unreachable");
    expect(consoleError).toHaveBeenCalledExactlyOnceWith("Health check: database ping failed: fetch failed");
  });

  it("reports unreachable when the ping throws before returning a promise", async () => {
    const ping = (): Promise<void> => {
      throw new Error("DATABASE_URL is missing");
    };
    expect(await checkDatabase(ping, 50)).toBe("unreachable");
    expect(consoleError).toHaveBeenCalledExactlyOnceWith(
      "Health check: database ping failed: DATABASE_URL is missing",
    );
  });

  it("reports unreachable when the ping outlasts the timeout", async () => {
    const neverSettles = (): Promise<void> => new Promise(() => {});
    expect(await checkDatabase(neverSettles, 10)).toBe("unreachable");
    expect(consoleError).toHaveBeenCalledExactlyOnceWith("Health check: database did not answer within 10 ms");
  });

  it("leaves no unhandled rejection when the ping fails after the timeout", async () => {
    const onUnhandled = vi.fn();
    process.on("unhandledRejection", onUnhandled);
    try {
      const failsLate = (): Promise<void> =>
        new Promise((_, reject) => setTimeout(() => reject(new Error("connection timeout")), 30));

      expect(await checkDatabase(failsLate, 10)).toBe("unreachable");
      await new Promise((resolve) => setTimeout(resolve, 60));

      expect(onUnhandled).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});

describe("healthResponse", () => {
  it("returns 200 with status ok when the database is ok", async () => {
    const response = healthResponse("ok");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", db: "ok" });
  });

  it("returns 503 with status error when the database is unreachable", async () => {
    const response = healthResponse("unreachable");

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "error", db: "unreachable" });
  });

  it("tells caches and CDNs never to store the result", () => {
    expect(healthResponse("ok").headers.get("cache-control")).toBe("no-store");
  });
});
