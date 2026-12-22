import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDb, getDb } from "@/lib/db/client";
import { DB_CHECK_TIMEOUT_MS } from "@/lib/health";
import { createTestDb } from "@/test/test-database";
import { GET } from "./route";

// connection() needs a live Next.js request; outside one it throws. `next build` shows the route as dynamic.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

// `.invalid` is reserved (RFC 6761) and never resolves, so the driver fails without touching any server.
const unreachableUrl = "postgresql://user:password@ep-unreachable.invalid/daybook";

describe("GET /api/health", () => {
  beforeEach(() => {
    vi.mocked(getDb).mockReset();
  });

  it("returns 200 when the database answers", async () => {
    vi.mocked(getDb).mockReturnValue(createTestDb());

    const response = await GET();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok", db: "ok" });
  });

  it("returns 503 when the database cannot be reached", async () => {
    vi.mocked(getDb).mockReturnValue(createDb(unreachableUrl));

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: "error", db: "unreachable" });
  });

  it("returns 503 in time when the database never answers the connection", async () => {
    // 192.0.2.0/24 is reserved for documentation (RFC 5737): nothing there answers.
    vi.mocked(getDb).mockReturnValue(createDb("postgresql://user:password@192.0.2.1/daybook"));
    const start = performance.now();

    const response = await GET();

    expect(response.status).toBe(503);
    expect(performance.now() - start).toBeLessThan(DB_CHECK_TIMEOUT_MS + 1_000);
  }, 10_000);
});
