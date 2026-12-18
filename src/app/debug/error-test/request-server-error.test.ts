import { describe, expect, it, vi } from "vitest";
import { requestServerError } from "./request-server-error";

describe("requestServerError", () => {
  it("POSTs to the error-test route and reports the status", async () => {
    const fetchImpl = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status: 500 })));

    await expect(requestServerError(fetchImpl)).resolves.toBe("Server answered 500");
    expect(fetchImpl).toHaveBeenCalledWith("/api/debug/error-test", { method: "POST" });
  });

  it("reports a network failure instead of rejecting", async () => {
    const fetchImpl = vi.fn<typeof fetch>(() => Promise.reject(new TypeError("Failed to fetch")));

    await expect(requestServerError(fetchImpl)).resolves.toBe("Request failed");
  });
});
