import { afterEach, describe, expect, it, vi } from "vitest";
import { isErrorTestEnabled } from "./error-test";

describe("isErrorTestEnabled", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is on only when ERROR_TEST_ENABLED is exactly 'true'", () => {
    vi.stubEnv("ERROR_TEST_ENABLED", "true");
    expect(isErrorTestEnabled()).toBe(true);
  });

  it.each([undefined, "", "1", "TRUE", "yes"])("is off for %s", (value) => {
    vi.stubEnv("ERROR_TEST_ENABLED", value);
    expect(isErrorTestEnabled()).toBe(false);
  });
});
