import { expect, test } from "@playwright/test";

test("the signed-out landing shows the sign-in card", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: "Daybook" })).toBeVisible();
  await expect(
    page.getByText("Your tasks, calendar, and daily focus in one place."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(
    page.getByText("Sign in with your Google account. No password to manage."),
  ).toBeVisible();
});

test("a callback access_denied error shows mapped copy, not the query value", async ({ page }) => {
  await page.goto("/?error=access_denied");

  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "Google sign-in was cancelled or not allowed for this account.",
  );
  await expect(page.getByText("access_denied")).toHaveCount(0);
});

test("an unknown callback error shows the generic message", async ({ page }) => {
  await page.goto("/?error=unexpected_code");

  await expect(page.locator("main").getByRole("alert")).toHaveText("Sign-in failed. Please try again.");
  await expect(page.getByText("unexpected_code")).toHaveCount(0);
});

test("sign-in asks to return to this site's landing on an error, and to /app on success", async ({ page, baseURL }) => {
  await page.route("**/api/auth/sign-in/social", () => new Promise<void>(() => {}));
  await page.goto("/");

  const request = page.waitForRequest("**/api/auth/sign-in/social");
  await page.getByRole("button", { name: "Continue with Google" }).click();

  expect((await request).postDataJSON()).toMatchObject({
    callbackURL: "/app",
    errorCallbackURL: `${baseURL}/`,
  });
});

test("retrying clears the callback error", async ({ page }) => {
  await page.route("**/api/auth/sign-in/social", () => new Promise<void>(() => {}));
  await page.goto("/?error=access_denied");
  await expect(page.locator("main").getByRole("alert")).toBeVisible();

  await page.getByRole("button", { name: "Continue with Google" }).click();

  await expect(page.getByRole("button", { name: "Signing in…" })).toBeVisible();
  await expect(page.locator("main").getByRole("alert")).toHaveCount(0);
});

test("the sign-in button shows a busy state while the request is in flight", async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/auth/sign-in/social", async (route) => {
    await gate;
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ message: "test failure" }),
    });
  });
  await page.goto("/");

  await page.getByRole("button", { name: "Continue with Google" }).click();

  const busyButton = page.getByRole("button", { name: "Signing in…" });
  await expect(busyButton).toHaveAttribute("aria-busy", "true");
  await expect(busyButton).toHaveAttribute("aria-disabled", "true");
  release();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});

test("coming back with the Back button resets a busy sign-in button", async ({ page }) => {
  await page.route("**/api/auth/sign-in/social", () => new Promise<void>(() => {}));
  await page.goto("/");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("button", { name: "Signing in…" })).toBeVisible();

  // Playwright's Chromium has no back/forward cache, so send the event a restored page gets.
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });

  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});

test("a failed sign-in request shows an error and returns the button to idle", async ({ page }) => {
  await page.route("**/api/auth/sign-in/social", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ message: "test failure" }),
    }),
  );
  await page.goto("/");

  await page.getByRole("button", { name: "Continue with Google" }).click();

  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "Could not start Google sign-in. Please try again.",
  );
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).not.toHaveAttribute(
    "aria-busy",
    "true",
  );
});
