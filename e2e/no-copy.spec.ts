import type { Page } from "@playwright/test";
import { expect as baseExpect, test } from "./fixtures/auth";
import { openCalendar, rangeHeading, seedCalendar } from "./fixtures/calendar";
import { BROWSER, openInboxAt } from "./fixtures/dates";
import { addTasks, allowStorage, detail, openInbox, PHONE, quickAdd, titleIn, titlesOf, waitForSaves, withoutCopy } from "./fixtures/tasks";

// The page before there is a copy on the device, and in a browser that cannot keep one (005-T4c). Nothing may be lost without a word.

const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });
test.afterEach(({ page }) => waitForSaves(page));

const PULL = "**/api/sync/pull**";
const notSaved = (page: Page, title: string) => page.getByRole("alert").filter({ hasText: `Could not add “${title}”.` });
const notice = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
const CANNOT_KEEP = "Daybook cannot keep your tasks on this device, so you can only read them here.";
const NOT_LOADED = "your tasks could not be loaded onto this device.";

async function add(page: Page, ...titles: string[]) {
  for (const title of titles) {
    await quickAdd(page).fill(title);
    await quickAdd(page).press("Enter");
  }
}

test("a change waits for a slow first download, and the browser asks before the page is closed", async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  const { promise: held, resolve: release } = Promise.withResolvers<void>();
  await page.route(PULL, async (route) => {
    await held;
    await route.continue();
  });
  await openInbox(page);
  await add(page, "Milk", "Bread");
  await expect(titlesOf(page)).toHaveText(["Bread", "Milk"]);
  await expect(page.getByRole("status").filter({ hasText: "Not saved yet: your tasks are still being loaded onto this device." })).toBeVisible();

  const asked = page.waitForEvent("dialog");
  await page.close({ runBeforeUnload: true });
  const dialog = await asked;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();

  release();
  await expect(page.getByText("Not saved yet:")).toHaveCount(0);
  await waitForSaves(page);
  await page.reload();
  await expect(titlesOf(page)).toHaveText(["Bread", "Milk"]);
});

const LEAVING = [
  { why: "this user signs out in another tab", message: "left", words: "because you were signed out.", button: "Sign in" },
  { why: "someone else signs in in another tab", message: "here", words: "because someone else signed in in this browser.", button: "Load again" },
];
for (const { why, message, words, button } of LEAVING) {
  test(`a change that waits says that it was not saved when ${why}`, async ({ page, signedInUser }) => {
    const { promise: held, resolve: release } = Promise.withResolvers<void>();
    await page.route(PULL, async (route) => {
      await held;
      await route.continue().catch(() => {});
    });
    await openInbox(page);
    // The page is ready for changes, and none waits yet.
    await quickAdd(page).fill("Milk");
    const userId = message === "left" ? signedInUser.id : crypto.randomUUID();
    if (message === "left") await quickAdd(page).press("Enter");
    // The other user's tab is heard first, and the change comes while the page is on its way out.
    const enter = message === "here";
    await quickAdd(page).evaluate(
      (field, { data, enter }) => {
        window.addEventListener("focusout", () => enter && setTimeout(() => (field as HTMLInputElement).form?.requestSubmit()), { once: true });
        new BroadcastChannel("daybook-account").postMessage(data);
      },
      { data: { kind: message, userId }, enter },
    );
    await expect(notSaved(page, "Milk")).toBeVisible();
    await expect(notice(page, words)).toBeVisible();
    // Hearing it once more must not take the page away before that was read.
    const again = page.waitForRequest((request) => request.isNavigationRequest(), { timeout: 1_500 }).then(() => "left", () => "stayed");
    await page.evaluate((data) => new BroadcastChannel("daybook-account").postMessage(data), { kind: message, userId });
    expect(await again).toBe("stayed");
    await expect(notSaved(page, "Milk")).toBeVisible();
    release();
    await Promise.all([page.waitForEvent("load"), notice(page, words).getByRole("button", { name: button }).click()]);
    // The start page sends a signed-in user on.
    await page.waitForURL("**/app");
    await waitForSaves(page);
    await expect(titlesOf(page)).toHaveCount(0);
  });
}

test.describe(PHONE.name, () => {
  test.use(PHONE.use);

  test("every change that waited says so if the first download fails, and can be saved by trying again", async ({ page, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    const { promise: held, resolve: release } = Promise.withResolvers<void>();
    await page.route(PULL, async (route) => {
      await held;
      await route.fulfill({ status: 500, body: "" });
    });
    await openInbox(page);
    await add(page, "Milk", "Bread");
    await expect(titlesOf(page)).toHaveText(["Bread", "Milk"]);
    release();
    await expect(notSaved(page, "Milk")).toBeVisible();
    await expect(notSaved(page, "Bread")).toBeVisible();
    await expect(notice(page, NOT_LOADED)).toBeVisible();
    await expect(titlesOf(page)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await page.unroute(PULL);
    // Trying one change again is enough to get the copy.
    await notSaved(page, "Milk").getByRole("button", { name: "Try again" }).click();
    await expect(titlesOf(page)).toHaveText(["Milk"]);
    await expect(notice(page, NOT_LOADED)).toHaveCount(0);
    await notSaved(page, "Bread").getByRole("button", { name: "Try again" }).click();
    await expect(titlesOf(page)).toHaveText(["Bread", "Milk"]);
    await waitForSaves(page);
    await page.reload();
    await expect(titlesOf(page)).toHaveText(["Bread", "Milk"]);
  });
});

test("without storage tasks can be read but not changed, until it is allowed", async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openInbox(page);
  await addTasks(page, "Milk");
  await waitForSaves(page);
  await withoutCopy(page);
  await expect(titlesOf(page)).toHaveText(["Milk"]);
  await expect(notice(page, CANNOT_KEEP)).toBeVisible();

  await page.getByRole("checkbox", { name: "Complete Milk" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Could not complete “Milk”." })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Complete Milk" })).not.toBeChecked();
  await titleIn(page, "Milk").click();
  const notes = detail(page).getByRole("textbox", { name: "Notes" });
  await notes.fill("2 litres");
  await expect(detail(page).getByRole("alert")).toContainText("Could not save change. Please try again.");
  await expect(notes).toHaveValue("2 litres");

  await allowStorage(page);
  await notice(page, CANNOT_KEEP).getByRole("button", { name: "Try again" }).click();
  await expect(notice(page, CANNOT_KEEP)).toHaveCount(0);
  // The text was sent again when its field lost the focus to that button.
  await expect(detail(page).getByRole("status").filter({ hasText: /^Sav/ })).toHaveText("Saved.");
  await waitForSaves(page);
  await page.evaluate(() => window.daybookDevice?.sync());
  await page.reload();
  await expect(notes).toHaveValue("2 litres");
});

test("without storage, signing out works", async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await withoutCopy(page);
  await openInbox(page);
  await expect(notice(page, CANNOT_KEEP)).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL("/");
});

test.describe("the calendar without a copy", () => {
  test.use(BROWSER);

  test("says when days cannot be loaded, and loads them again", async ({ page, signedInUser }) => {
    const calendar = /\/api\/web\/calendar/;
    const fail = () => page.route(calendar, (route) => route.fulfill({ status: 500, body: "" }));
    await openInboxAt(page, signedInUser.id);
    await seedCalendar(signedInUser.id, { inbox: { Today: { dueDate: "2027-03-04" }, "Next month": { dueDate: "2027-04-10" } }, work: {} });
    await withoutCopy(page);
    await fail();
    await openCalendar(page);
    const failed = page.getByRole("alert").filter({ hasText: "Could not load calendar tasks. Please try again." });
    await expect(failed).toBeVisible();
    await page.unroute(calendar);
    await failed.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("button", { name: "Today", exact: true }).last()).toBeVisible();

    await fail();
    await page.getByRole("button", { name: "Load 30 more days" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Could not load more days." })).toBeVisible();
    await page.unroute(calendar);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: "Next month", exact: true })).toBeVisible();
    await expect(rangeHeading(page)).toHaveText("4 Mar – 2 May");
  });
});
