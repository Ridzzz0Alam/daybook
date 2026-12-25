import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { config, proxy } from "./proxy";

function request(path: string, cookie?: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : undefined,
  });
}

describe("proxy (error-test gate)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("answers 404 before any rendering while ERROR_TEST_ENABLED is not 'true'", () => {
    vi.stubEnv("ERROR_TEST_ENABLED", undefined);

    const response = proxy(request("/debug/error-test"));
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("also gates the API test route", () => {
    vi.stubEnv("ERROR_TEST_ENABLED", undefined);

    const response = proxy(request("/api/debug/error-test"));
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it("lets the request through when enabled", () => {
    vi.stubEnv("ERROR_TEST_ENABLED", "true");

    expect(proxy(request("/debug/error-test")).headers.get("x-middleware-next")).toBe("1");
  });

  it("runs on the error-test and /app paths", () => {
    expect(config.matcher).toEqual(["/debug/:path*", "/api/debug/:path*", "/app", "/app/:path*"]);
  });
});

describe("proxy (/app redirect)", () => {
  it("redirects /app to / without a session cookie", () => {
    const response = proxy(request("/app"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/");
  });

  it("redirects nested /app paths to / without a session cookie", () => {
    const response = proxy(request("/app/settings"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/");
  });

  it("lets /app through with a session cookie", () => {
    const response = proxy(request("/app", "better-auth.session_token=token"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("accepts the __Secure- cookie name used on https", () => {
    const response = proxy(request("/app", "__Secure-better-auth.session_token=token"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("lets nested /app paths through with a session cookie", () => {
    const response = proxy(request("/app/settings", "better-auth.session_token=token"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("takes the query out of the address of a page, and gives it in a header", () => {
    const response = proxy(request("/app/calendar?view=week&date=2027-03-04", "better-auth.session_token=token"));

    expect(response.headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/app/calendar");
    expect(response.headers.get("x-middleware-request-x-page-query")).toBe("?view=week&date=2027-03-04");
  });

  it("does the same for a server action, which can answer with the page", () => {
    const action = new NextRequest("http://localhost:3000/app?task=1", {
      method: "POST",
      headers: { "next-action": "action-id" },
    });

    expect(proxy(action).headers.get("x-middleware-rewrite")).toBe("http://localhost:3000/app");
  });

  it.each(["", "?task=2"])("does not take the header from the browser, with the query %j", (query) => {
    const page = new NextRequest(`http://localhost:3000/app${query}`, {
      headers: { cookie: "better-auth.session_token=token", "x-page-query": "?task=1" },
    });

    expect(proxy(page).headers.get("x-middleware-request-x-page-query")).toBe(query);
  });

  it("leaves server actions to their own session check", () => {
    // Redirecting the action's POST gives the client a page instead of an action result.
    const action = new NextRequest("http://localhost:3000/app/settings", {
      method: "POST",
      headers: { "next-action": "action-id" },
    });

    expect(proxy(action).headers.get("x-middleware-next")).toBe("1");
  });

  it("never redirects / itself, even with a session cookie", () => {
    const response = proxy(request("/", "better-auth.session_token=token"));

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
  });
});
