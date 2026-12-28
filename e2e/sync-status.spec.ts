import type { Browser, BrowserContext, Page } from "@playwright/test";
import { expect as baseExpect, test } from "./fixtures/auth";
import { addTasks, detail, HAS_COPY, openInbox, SCREENS, titleIn, waitForSaves } from "./fixtures/tasks";
import { chooseAction } from "./fixtures/repeats";

// What the user sees of sync (005-T5a).

const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });
test.skip(!HAS_COPY, "The app was built without it");

const status = (page: Page) => page.getByRole("button", { name: /^Sync status:/ });
const panel = (page: Page) => page.getByRole("dialog", { name: "Sync" });
const notesOn = (page: Page) => detail(page).getByRole("textbox", { name: "Notes" });
const version = (page: Page) => detail(page).getByRole("region", { name: "Other version of the notes" });
const link = (page: Page, name: string) => page.getByRole("navigation").getByRole("link", { name });

async function openWithCopy(page: Page) {
  await openInbox(page);
  await expect.poll(() => page.evaluate(() => window.daybookDevice !== undefined)).toBe(true);
}

async function otherDevice(browser: Browser, context: BrowserContext): Promise<Page> {
  const other = await browser.newContext({ storageState: await context.storageState() });
  const page = await other.newPage();
  await openWithCopy(page);
  return page;
}

for (const { name, use } of SCREENS) {
  test.describe(name, () => {
    test.use(use);
    test("says that there is no connection and what waits, and nothing when all is well", async ({ page, context, signedInUser }) => {
      expect(signedInUser.id).toBeTruthy();
      const isPhone = use.viewport.width < 1024;
      await openWithCopy(page);
      await expect(status(page)).toHaveCount(0);

      await context.setOffline(true);
      await expect(status(page)).toHaveText("Offline");
      await expect(page.getByText("You are offline. Changes are kept on this device.")).toBeAttached();
      await addTasks(page, "Milk");
      await expect(status(page)).toHaveText(isPhone ? "1 waiting" : "Offline · 1 waiting");
      await expect(status(page)).toHaveAccessibleName("Sync status: offline, 1 change waiting");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

      await status(page).focus();
      await page.keyboard.press("Enter");
      await expect(panel(page)).toContainText("1 change is kept on this device and will be saved when you are back.");
      await expect(panel(page).getByRole("button", { name: "Try now" })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(status(page)).toBeFocused();

      await page.keyboard.press("Enter");
      await context.setOffline(false);
      await expect(panel(page)).toContainText("All changes are saved.");
      await expect(panel(page)).toContainText("Last updated today, ");
      await expect(status(page)).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(page.locator("#main-content")).toBeFocused();
      await expect(page.getByText("Back online. All changes are saved.")).toBeAttached();
    });
  });
}

test("what needs a connection says so, and works again afterwards", async ({ page, context, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openWithCopy(page);
  await addTasks(page, "Milk");
  await chooseAction(page, "Milk", "Delete");
  await waitForSaves(page);
  await link(page, "Trash").click();
  const [empty, forGood, signOut] = ["Empty trash", "Delete for good Milk", "Sign out"].map((name) => page.getByRole("button", { name }));
  await context.setOffline(true);
  for (const button of [empty!, forGood!, signOut!]) {
    await expect(button).toHaveAttribute("aria-disabled", "true");
    await expect(button).toHaveAccessibleDescription("Needs a connection.");
    await button.click({ force: true });
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL("/app/trash");

  await context.setOffline(false);
  await expect(signOut!).not.toHaveAttribute("aria-disabled", "true");
  await empty!.click();
  // The connection goes while the question is open.
  await context.setOffline(true);
  await page.getByRole("dialog").getByRole("button", { name: "Empty trash" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Could not reach Daybook. Nothing was deleted.");
  await context.setOffline(false);
  await page.getByRole("dialog").getByRole("button", { name: "Empty trash" }).click();
  await expect(page.getByText("Trash is empty.").first()).toBeVisible();

  await link(page, "Settings").click();
  const save = page.getByRole("button", { name: "Save settings" });
  await expect(save).toBeVisible();
  await context.setOffline(true);
  await expect(save).toHaveAccessibleDescription("Needs a connection.");
  await context.setOffline(false);
  await save.click();
  await expect(page.getByText("Settings saved.")).toBeVisible();
});

test("a change that is refused says which one and why, and its text can be copied", async ({ page, context, browser, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openWithCopy(page);
  await addTasks(page, "Buy milk");
  await waitForSaves(page);
  const phone = await otherDevice(browser, context);

  await context.setOffline(true);
  await titleIn(page, "Buy milk").click();
  await notesOn(page).fill("2 litres, oat");
  await notesOn(page).blur();
  await expect(status(page)).toHaveText("Offline · 1 waiting");
  await chooseAction(phone, "Buy milk", "Delete");
  await link(phone, "Trash").click();
  await phone.getByRole("button", { name: "Delete for good Buy milk" }).click();
  await phone.getByRole("dialog").getByRole("button", { name: "Delete for good" }).click();
  await expect(phone.getByText("Trash is empty.").first()).toBeVisible();
  await phone.context().close();

  await context.setOffline(false);
  await expect(status(page)).toHaveText("1 problem");
  await expect(page.getByText("Could not save a change to “Buy milk”.")).toBeAttached();
  // Said at the same moment, and it must not claim more than is true.
  await expect(page.getByText("Back online. All other changes are saved.")).toBeAttached();
  await expect(page.getByText("Could not save a change to “Buy milk”.")).toBeAttached();
  await status(page).click();
  const card = panel(page).getByRole("listitem", { name: "Buy milk" });
  await expect(card).toContainText("Not saved: it was deleted for good on another device.");
  await expect(card).toContainText("Your text: “2 litres, oat”");
  await card.getByRole("button", { name: "Copy text" }).click();
  await expect(card.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("2 litres, oat");
  await card.getByRole("button", { name: "Dismiss" }).click();
  await expect(card).toHaveCount(0);
  await expect(panel(page).getByRole("heading", { name: "Sync" })).toBeFocused();
  await expect(status(page)).toHaveCount(0);
});

test("notes that were changed on two devices: the other text can be added, and that undone", async ({ page, context, browser, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openWithCopy(page);
  await addTasks(page, "Shopping");
  await waitForSaves(page);
  const phone = await otherDevice(browser, context);
  await titleIn(phone, "Shopping").click();
  await titleIn(page, "Shopping").click();

  await context.setOffline(true);
  await notesOn(page).fill("Milk, 1 litre");
  await notesOn(page).blur();
  await expect(status(page)).toHaveText("Offline · 1 waiting");
  await notesOn(phone).fill("Oat milk");
  await notesOn(phone).blur();
  // Only then is it among the changes that `waitForSaves` counts.
  await expect(detail(phone).getByText("Saved.", { exact: true })).toBeVisible();
  await waitForSaves(phone);
  await context.setOffline(false);

  await expect(version(page)).toContainText("Milk, 1 litre");
  await expect(notesOn(page)).toHaveValue("Oat milk");
  await expect(page.getByText("These notes were also changed on another device. The other text is below them.")).toBeAttached();
  // What is in the field and not saved yet counts.
  await notesOn(page).press("End");
  await page.keyboard.type(", bread");
  await version(page).getByRole("button", { name: "Add to notes" }).click();
  await expect(notesOn(page)).toHaveValue("Oat milk, bread\n\nMilk, 1 litre");
  await expect(version(page)).toHaveCount(0);
  await expect(notesOn(page)).toBeFocused();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(notesOn(page)).toHaveValue("Oat milk, bread");
  await expect(version(page)).toHaveCount(1);

  // There is no room for it.
  await notesOn(page).fill("x".repeat(19_995));
  await version(page).getByRole("button", { name: "Add to notes" }).click();
  await expect(version(page).getByRole("alert")).toHaveText("The notes would be longer than 20,000 characters. Copy the text instead.");
  await expect(notesOn(page)).toHaveValue("x".repeat(19_995));

  await version(page).getByRole("button", { name: "Dismiss" }).click();
  await expect(version(page)).toHaveCount(0);
  await waitForSaves(page);
  await phone.evaluate(() => window.daybookDevice?.sync());
  await expect(version(phone)).toHaveCount(0);
  await phone.context().close();
});
