import { afterEach, describe, expect, it, vi } from "vitest";
import { config, proxy } from "./proxy";

describe("proxy (error-test gate)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("answers 404 before any rendering while ERROR_TEST_ENABLED is not 'true'", () => {
    vi.stubEnv("ERROR_TEST_ENABLED", undefined);

    const response = proxy();
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("lets the request through when enabled", () => {
    vi.stubEnv("ERROR_TEST_ENABLED", "true");

    expect(proxy().headers.get("x-middleware-next")).toBe("1");
  });

  it("runs only on the error-test paths", () => {
    expect(config.matcher).toEqual(["/debug/:path*", "/api/debug/:path*"]);
  });
});
