import type { Page } from "@playwright/test";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { expect as baseExpect, test } from "./fixtures/auth";
import { addTasks, detail, HAS_COPY, openInbox, titleIn, titlesOf, waitForSaves } from "./fixtures/tasks";

// Signing out, and a session that ends, with the copy on the device (005-T5a).

const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });

const signOut = (page: Page) => page.getByRole("button", { name: "Sign out", exact: true });
const status = (page: Page) => page.getByRole("button", { name: /^Sync status:/ });
const copies = (page: Page) =>
  page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name ?? "").filter((name) => name.startsWith("daybook-")));

async function openWithCopy(page: Page) {
  await openInbox(page);
  await expect.poll(() => page.evaluate(() => window.daybookDevice !== undefined)).toBe(true);
}

/** Lets nothing be sent, though the browser has a connection. */
const holdPushes = (page: Page) => page.route("**/api/sync/push", (route) => route.abort());

test("without the copy, signing out is as before, and nothing speaks of a connection", async ({ page, context, signedInUser }) => {
  test.skip(HAS_COPY, "The app was built with it");
  expect(signedInUser.id).toBeTruthy();
  await openInbox(page);
  await context.setOffline(true);
  await expect(signOut(page)).not.toHaveAttribute("aria-disabled", "true");
  await expect(status(page)).toHaveCount(0);
  await expect(page.getByText("Needs a connection.")).toHaveCount(0);
  await context.setOffline(false);
  await signOut(page).click();
  await expect(page).toHaveURL("/");
  expect(await copies(page)).toEqual([]);
});

test.describe("with the copy", () => {
  test.skip(!HAS_COPY, "The app was built without it");

  test("sends what waits, deletes the copy, and sends the other tabs away", async ({ page, context, authHelpers, signedInUser }) => {
    await openWithCopy(page);
    const second = await context.newPage();
    await openWithCopy(second);
    await context.setOffline(true);
    await addTasks(page, "Milk");
    await context.setOffline(false);
    await signOut(page).click();
    await expect(page).toHaveURL("/");
    await expect(second).toHaveURL("/");
    await expect.poll(() => copies(page)).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("daybook-leaving"))).toBeNull();

    await context.addCookies(await authHelpers.getCookies({ userId: signedInUser.id }));
    await openWithCopy(page);
    await expect(titlesOf(page)).toHaveText(["Milk"]);
  });

  test("asks before changes are lost", async ({ page, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    await openWithCopy(page);
    await holdPushes(page);
    await addTasks(page, "Milk");
    await signOut(page).click();
    const dialog = page.getByRole("dialog", { name: "1 change is not saved yet" });
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialog).toHaveCount(0);
    // It goes on as before.
    await addTasks(page, "Bread");
    await signOut(page).click();
    await page.getByRole("dialog", { name: "2 changes are not saved yet" }).getByRole("button", { name: "Sign out and lose them" }).click();
    await expect(page).toHaveURL("/");
    await expect.poll(() => copies(page)).toEqual([]);
  });

  test("says which text is not saved, and works once that is put right", async ({ page, context, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    await openWithCopy(page);
    await addTasks(page, "Milk");
    await titleIn(page, "Milk").click();
    const notes = detail(page).getByRole("textbox", { name: "Notes" });
    await notes.fill("x".repeat(20_001));
    await signOut(page).click();
    await expect(page.getByRole("navigation", { name: "Account" }).getByRole("alert")).toHaveText(
      "The notes of “Milk” are not saved. Open the task and shorten or clear them, then sign out again.",
    );
    const second = await context.newPage();
    await openWithCopy(second);
    await signOut(second).click();
    await expect(second.getByRole("navigation", { name: "Account" }).getByRole("alert")).toContainText("The notes of “Milk” are not saved in another tab.");
    await notes.fill("Two litres");
    await signOut(page).click();
    await expect(page).toHaveURL("/");
    await expect(second).toHaveURL("/");
  });

  test("a session that ended keeps what waits until the same user is back", async ({ page, context, authHelpers, signedInUser }) => {
    await openWithCopy(page);
    await context.clearCookies();
    await addTasks(page, "Milk");
    await expect(status(page)).toHaveText("Sign in to save");
    await status(page).click();
    const panel = page.getByRole("dialog", { name: "Sync" });
    await expect(panel).toContainText("You were signed out. Sign in as the same user to save 1 change.");
    await panel.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
    expect(await copies(page)).toHaveLength(1);

    await context.addCookies(await authHelpers.getCookies({ userId: signedInUser.id }));
    await openInbox(page);
    await waitForSaves(page);
    await expect(titleIn(page, "Milk")).toBeVisible();
    await expect(status(page)).toHaveCount(0);
  });

  test("another user never sees what the first one left, and an old tab makes way", async ({ page, context, authHelpers, signedInUser }) => {
    await openWithCopy(page);
    await holdPushes(page);
    await addTasks(page, "Secret");
    const [other] = await createTestUsers(1, authHelpers);
    if (!other) throw new Error("There is no second user");
    try {
      await context.clearCookies();
      await context.addCookies(await authHelpers.getCookies({ userId: other.id }));
      const theirs = await context.newPage();
      await openWithCopy(theirs);
      await expect(theirs.getByText("Secret")).toHaveCount(0);
      await addTasks(theirs, "Theirs");
      await waitForSaves(theirs);
      // The old tab, without being touched.
      await expect(titlesOf(page)).toHaveText(["Theirs"]);
      await signOut(theirs).click();
      await expect(theirs).toHaveURL("/");
      await expect(page).toHaveURL("/");
      expect(await copies(theirs)).toEqual([`daybook-${signedInUser.id}`]);

      await page.unrouteAll({ behavior: "wait" });
      await context.addCookies(await authHelpers.getCookies({ userId: signedInUser.id }));
      await openInbox(page);
      await waitForSaves(page);
      await expect(titlesOf(page)).toHaveText(["Secret"]);
      await theirs.close();
    } finally {
      await expect(() => deleteTestUsers([other.id], authHelpers)).toPass({ timeout: 10_000 });
    }
  });

  test("a sign-out that was interrupted is finished at the next start, wherever that is", async ({ page, context, authHelpers, signedInUser }) => {
    const interrupt = (step: string) =>
      page.evaluate(([id, value]) => localStorage.setItem("daybook-leaving", JSON.stringify({ [id!]: value })), [signedInUser.id, step]);
    // The server was never reached: the session is still there.
    await openWithCopy(page);
    await interrupt("ending");
    await page.goto("/app");
    await expect(page).toHaveURL("/");
    await expect.poll(() => copies(page)).toEqual([]);

    // The session was over, and the copy not deleted yet.
    await context.addCookies(await authHelpers.getCookies({ userId: signedInUser.id }));
    await openWithCopy(page);
    await interrupt("ending");
    await context.clearCookies();
    await page.goto("/app");
    await expect(page).toHaveURL("/");
    await expect.poll(() => copies(page)).toEqual([]);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("daybook-leaving"))).toBeNull();
  });
});
