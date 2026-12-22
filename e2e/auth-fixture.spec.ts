import { expect, test } from "./fixtures/auth";

// No signed-in page exists until spec 002 T6 (`/app`), so the session endpoint stands in for one.
test("the signed-in fixture gives the browser a session the app accepts", async ({ page, signedInUser }) => {
  await page.goto("/api/auth/get-session");

  const session: unknown = JSON.parse((await page.locator("body").textContent()) ?? "null");
  expect(session).toMatchObject({ user: { id: signedInUser.id, email: signedInUser.email } });
});

test("without the fixture the browser is signed out", async ({ page }) => {
  await page.goto("/api/auth/get-session");

  expect(JSON.parse((await page.locator("body").textContent()) ?? "")).toBeNull();
});
