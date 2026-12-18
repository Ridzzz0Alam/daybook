import { expect, test } from "@playwright/test";

// ERROR_TEST_ENABLED is unset locally and in CI, so both error-test endpoints must be real 404s.
test("the error-test page is a 404 while disabled", async ({ request }) => {
  const response = await request.get("/debug/error-test");

  expect(response.status()).toBe(404);
});

test("the error-test route is a 404 while disabled", async ({ request }) => {
  const response = await request.post("/api/debug/error-test");

  expect(response.status()).toBe(404);
});
