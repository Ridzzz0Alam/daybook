import { expect, test } from "@playwright/test";

test("health check reports the app and database as up", async ({ request }) => {
  const response = await request.get("/api/health");

  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(await response.json()).toEqual({ status: "ok", db: "ok" });
});

test("the live check reports the app alone as up, and is not cached", async ({ request }) => {
  const response = await request.get("/api/health/live");

  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toBe("no-store");
  expect(await response.json()).toEqual({ status: "ok" });
});
