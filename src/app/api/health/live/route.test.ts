import { expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { GET } from "./route";

vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/db/client", () => ({ getDb: vi.fn() }));

it("says that the app answers, without asking the database", async () => {
  const response = await GET();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ status: "ok" });
  expect(getDb).not.toHaveBeenCalled();
});
