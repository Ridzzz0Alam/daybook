import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

// connection() needs a live Next.js request; outside one it throws.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: vi.fn(() => Promise.resolve()),
}));

describe("POST /api/debug/error-test", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is a 404 unless ERROR_TEST_ENABLED is 'true'", async () => {
    vi.stubEnv("ERROR_TEST_ENABLED", undefined);

    await expect(POST()).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_HTTP_ERROR_FALLBACK;404") });
  });

  it("throws the test error when enabled, for onRequestError to report", async () => {
    vi.stubEnv("ERROR_TEST_ENABLED", "true");

    await expect(POST()).rejects.toThrow("Daybook test error from the server");
  });
});
