import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { expect, test } from "./fixtures/auth";

test("signed out, /app redirects to / and offers sign-in", async ({ page }) => {
  await page.goto("/app");

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { level: 1, name: "Daybook" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});

test("signed out, /app/settings redirects to /", async ({ page }) => {
  await page.goto("/app/settings");

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});

test("signed in, / redirects to /app", async ({ page, signedInUser }) => {
  await page.goto("/");

  await expect(page).toHaveURL("/app", { timeout: 15_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Welcome to Daybook" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
  expect(signedInUser.id).toBeTruthy();
});

test("signed in, /app opens the signed-in shell", async ({ page, signedInUser }) => {
  await page.goto("/app");

  await expect(page).toHaveURL("/app");
  await expect(page.getByRole("link", { name: "Daybook" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expect(page.getByText("You are signed in.")).toBeVisible();
  expect(signedInUser.id).toBeTruthy();
});

test("sign out deletes the session and returns to /", async ({ page, context, signedInUser }) => {
  const signedInCookies = await context.cookies();
  await page.goto("/app");
  await expect(page.getByRole("heading", { level: 1, name: "Welcome to Daybook" })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await page.goto("/app");
  await expect(page).toHaveURL("/");

  // The old cookie no longer works, so the session row is gone and not only the browser's cookie.
  await context.addCookies(signedInCookies);
  const session = await page.request.get("/api/auth/get-session");
  expect(await session.json()).toBeNull();
  expect(signedInUser.id).toBeTruthy();
});

test("a failed sign-out shows an inline error and returns the button to idle", async ({
  page,
  signedInUser,
}) => {
  await page.route("**/api/auth/sign-out", (route) =>
    route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ message: "test failure" }),
    }),
  );
  await page.goto("/app");

  await page.getByRole("button", { name: "Sign out" }).click();

  await expect(page.getByText("Could not sign out. Please try again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  expect(signedInUser.id).toBeTruthy();
});

test("a stale session cookie shows the signed-out landing without a redirect loop", async ({
  page,
  context,
  authHelpers,
}) => {
  const [user] = await createTestUsers(1, authHelpers);
  if (!user) throw new Error("createTestUsers(1) returned no user");
  let deleted = false;
  try {
    await context.addCookies(await authHelpers.getCookies({ userId: user.id }));
    await deleteTestUsers([user.id], authHelpers);
    deleted = true;

    await page.goto("/");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("heading", { level: 1, name: "Daybook" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    await expect(page.locator("main").getByRole("alert")).toHaveCount(0);

    await page.goto("/app");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  } finally {
    if (!deleted) await deleteTestUsers([user.id], authHelpers);
  }
});
