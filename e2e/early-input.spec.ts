import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/auth";
import { openInbox, quickAdd, titlesOf, waitForSaves } from "./fixtures/tasks";

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

/** Opens the Inbox without its scripts, as on a slow connection. The answer lets them through. */
async function openWithoutScripts(page: Page): Promise<() => void> {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await released;
    await route.continue();
  });
  await openInbox(page, "commit");
  await expect(quickAdd(page)).toBeVisible();
  return release;
}

test("a task added before the page is ready is saved once", async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  const release = await openWithoutScripts(page);
  await quickAdd(page).fill("Early");
  await quickAdd(page).press("Enter");
  release();
  await expect(titlesOf(page)).toHaveText(["Early"]);
  await expect(quickAdd(page)).toHaveValue("");

  await quickAdd(page).fill("Next");
  await quickAdd(page).press("Enter");
  await expect(titlesOf(page)).toHaveText(["Next", "Early"]);
  await waitForSaves(page);
  await page.reload();
  await expect(titlesOf(page)).toHaveText(["Next", "Early"]);
});

test("an early title that is refused stays in the field", async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  const release = await openWithoutScripts(page);
  await quickAdd(page).fill("x".repeat(501));
  await quickAdd(page).press("Enter");
  release();
  await expect(page.getByRole("alert").filter({ hasText: "Title must be between 1 and 500 characters." })).toBeVisible();
  await expect(quickAdd(page)).toHaveValue("x".repeat(501));
  await expect(page.getByText("No tasks yet.")).toBeVisible();
});

test("text typed before the page is ready can be added afterwards", async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  const release = await openWithoutScripts(page);
  await quickAdd(page).fill("Early");
  release();
  await page.waitForFunction(() =>
    Object.keys(document.querySelector("main form input") ?? {}).some((key) => key.startsWith("__reactProps")),
  );
  await expect(quickAdd(page)).toHaveValue("Early");
  await quickAdd(page).press("Enter");
  await expect(titlesOf(page)).toHaveText(["Early"]);
});
