import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorTestControls } from "./error-test-controls";

// connection() needs a live Next.js request; outside one it throws.
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: vi.fn(() => Promise.resolve()),
}));

describe("ErrorTestControls", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is a 404 unless ERROR_TEST_ENABLED is 'true'", async () => {
    vi.stubEnv("ERROR_TEST_ENABLED", "");

    await expect(ErrorTestControls()).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_HTTP_ERROR_FALLBACK;404") });
  });

  it("renders the test controls when enabled", async () => {
    vi.stubEnv("ERROR_TEST_ENABLED", "true");

    await expect(ErrorTestControls()).resolves.toBeTruthy();
  });
});
