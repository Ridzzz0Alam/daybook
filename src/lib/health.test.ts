import { describe, expect, it } from "vitest";
import { checkDatabase, healthResponse } from "./health";

describe("checkDatabase", () => {
  it("reports ok when the ping resolves", async () => {
    expect(await checkDatabase(() => Promise.resolve(), 50)).toBe("ok");
  });

  it("reports unreachable when the ping rejects", async () => {
    expect(await checkDatabase(() => Promise.reject(new Error("fetch failed")), 50)).toBe("unreachable");
  });

  it("reports unreachable when the ping throws before returning a promise", async () => {
    const ping = (): Promise<void> => {
      throw new Error("DATABASE_URL is missing");
    };
    expect(await checkDatabase(ping, 50)).toBe("unreachable");
  });

  it("reports unreachable when the ping outlasts the timeout", async () => {
    const neverSettles = (): Promise<void> => new Promise(() => {});
    expect(await checkDatabase(neverSettles, 10)).toBe("unreachable");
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
