import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/auth";
import { cardsOf, openBoard, SLOW } from "./fixtures/board";
import {
  BROWSER,
  chooseChangeDate,
  day,
  dueButton,
  expectDue,
  NOON,
  openInboxAt,
  picker,
  pickerField,
  savePicker,
} from "./fixtures/dates";
import {
  addTasks,
  allowSaves,
  DESKTOP,
  detail,
  failSaves,
  holdScripts,
  openInbox,
  PHONE,
  quickAdd,
  SCREENS,
  titleIn,
  titlesOf,
  waitForSaves,
  HAS_COPY,
  NO_REQUEST,
} from "./fixtures/tasks";

test.use(BROWSER);
// Changes are saved one at a time, and in CI each can take over a second.
test.describe.configure({ timeout: 90_000 });

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

/** The button that takes the date away from the words, which is only there with a date. */
const dismissButton = (page: Page, phrase: string) =>
  page.getByRole("button", { name: `Keep “${phrase}” as text`, exact: true });
const anyDate = (page: Page) => page.getByRole("button", { name: /^Keep “.*” as text$/ });
const keepButton = (page: Page) => page.getByRole("button", { name: "Keep as text", exact: true });
const announced = (page: Page) => page.locator("form").getByRole("status");
const widthOf = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);

// It is Thursday, 4 March 2027. Browsers differ in the comma after the weekday.
for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("a date typed with a new task is shown, saved, and can be kept as text", async ({ page, signedInUser }) => {
      const { width } = screen.use.viewport;
      await openInboxAt(page, signedInUser.id);
      await quickAdd(page).fill("Send report tomorrow 5pm");
      await expect(page.getByText(/^“tomorrow 5pm” → Fri,? 5 March 2027, 17:00$/)).toBeVisible();
      await expect(announced(page)).toHaveText(
        /^Date detected: Fri,? 5 March 2027, 17:00\. To keep it as text, press Tab, then Enter\.$/,
      );
      expect(await widthOf(page)).toBe(width);

      await quickAdd(page).press("Enter");
      await expect(quickAdd(page)).toHaveValue("");
      await expect(quickAdd(page)).toBeFocused();
      await expect(anyDate(page)).toHaveCount(0);
      await expectDue(page, "Send report", "Tomorrow, 17:00");
      await expect(page.getByText(/^Due Fri,? 5 Mar, 17:00\.$/)).toBeVisible();

      await keepButton(page).click();
      await expect(titlesOf(page)).toHaveText(["Send report tomorrow 5pm"]);
      await expectDue(page, "Send report tomorrow 5pm", "");
      await expect(keepButton(page)).toHaveCount(0, { timeout: 20_000 });

      // Without "Keep as text", the date stays.
      await addTasks(page, "Call Bob");
      await quickAdd(page).fill("Pay rent on friday");
      await quickAdd(page).press("Enter");
      await waitForSaves(page);
      await page.reload();
      await expect(titlesOf(page)).toHaveText([/^Pay rent/, "Call Bob", "Send report tomorrow 5pm"]);
      await expectDue(page, "Pay rent", "Tomorrow");
      await expectDue(page, "Send report tomorrow 5pm", "");
    });

    test("the date picker understands the same phrases, and shows the date", async ({ page, signedInUser }) => {
      await openInboxAt(page, signedInUser.id);
      await addTasks(page, "Send report");
      await chooseChangeDate(page, "Send report");
      const field = pickerField(page, "Due date");
      await field.fill("next friday 5pm");
      await expect(field).toHaveAccessibleDescription(/^Fri,? 12 March 2027, 17:00$/);
      await expect(picker(page).getByRole("status")).toHaveText(/^Fri,? 12 March 2027, 17:00$/);
      await expect(pickerField(page, "Time")).toHaveValue("17:00");
      await expect(day(page, "12 March 2027")).toHaveAttribute("aria-pressed", "true");
      expect(await picker(page).evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);

      // Half a phrase is no error. Without the time in the words, it goes from its field too.
      await field.fill("next fri");
      await expect(field).toHaveAccessibleDescription(/^Fri,? 12 March 2027$/);
      await expect(pickerField(page, "Time")).toHaveCount(0);
      await field.fill("next");
      await expect(field).toHaveAccessibleDescription("");
      await expect(picker(page).getByRole("alert")).toHaveCount(0);

      await field.fill("tomorrow at 9:30");
      await field.press("Enter");
      await expect(picker(page)).toHaveCount(0, { timeout: 20_000 });
      await expectDue(page, "Send report", "Tomorrow, 09:30");

      await chooseChangeDate(page, "Send report");
      await field.fill("2027-03-20");
      await savePicker(page);
      await expectDue(page, "Send report", "20 Mar, 09:30");
    });
  });
}

test("a date is dismissed with the keyboard, and the same words are no date again in that field", async ({
  page,
  signedInUser,
}) => {
  await openInboxAt(page, signedInUser.id);
  await quickAdd(page).fill("Read Tomorrow");
  await page.keyboard.press("Tab");
  await expect(dismissButton(page, "Tomorrow")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(quickAdd(page)).toBeFocused();
  await expect(anyDate(page)).toHaveCount(0);
  await expect(announced(page)).toHaveText("Kept as text.");

  await page.keyboard.type(" and return it tomorrow");
  await expect(quickAdd(page)).toHaveValue("Read Tomorrow and return it tomorrow");
  await expect(anyDate(page)).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expectDue(page, "Read Tomorrow and return it tomorrow", "");
  await expect(keepButton(page)).toHaveCount(0);

  // The next task starts again, and so does a field that was emptied.
  await quickAdd(page).fill("Read tomorrow");
  await dismissButton(page, "tomorrow").click();
  await expect(anyDate(page)).toHaveCount(0);
  await quickAdd(page).fill("");
  await quickAdd(page).fill("Read tomorrow");
  await expect(dismissButton(page, "tomorrow")).toBeVisible();
  await quickAdd(page).fill("tomorrow");
  await expect(anyDate(page)).toHaveCount(0);
  await quickAdd(page).press("Enter");
  await expectDue(page, "tomorrow", "");
});

test.describe(PHONE.name, () => {
  test.use(PHONE.use);

  test("a column of a board takes a typed date too", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await expect(quickAdd(page)).toBeVisible();
    await openBoard(page, signedInUser.id, { "No column": 1 });
    await page.getByRole("button", { name: "+ Add task to No column" }).click();
    const field = page.getByRole("textbox", { name: "Add a task to No column" });
    await field.fill("Buy paint tomorrow");
    await expect(dismissButton(page, "tomorrow")).toBeVisible();
    expect(await widthOf(page)).toBe(PHONE.use.viewport.width);
    await field.press("Enter");
    const card = cardsOf(page, "No column").last();
    await expect(card).toContainText("Buy paint");
    await expect(card).toContainText("Due: Tomorrow");
    await keepButton(page).click();
    await expect(card).toContainText("Buy paint tomorrow");
    await expect(card).not.toContainText("Due:");
    await waitForSaves(page);
    await page.reload();
    await expect(card).toContainText("Buy paint tomorrow", SLOW);
    await expect(card).not.toContainText("Due:");
  });
});

test.describe(DESKTOP.name, () => {
  test.use(DESKTOP.use);

  test("a subtask and a changed title never get a date", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await addTasks(page, "Trip");
    await titleIn(page, "Trip").click();
    const subtask = detail(page).getByRole("textbox", { name: "Add a subtask" });
    await subtask.fill("Book hotel tomorrow");
    await expect(anyDate(page)).toHaveCount(0);
    await subtask.press("Enter");
    await expect(detail(page).getByRole("button", { name: "Book hotel tomorrow", exact: true })).toBeVisible();

    const title = detail(page).getByRole("textbox", { name: "Task title" });
    await title.fill("Trip on friday");
    await title.press("Enter");
    await expect(titleIn(page, "Trip on friday")).toBeVisible();
    await expect(dueButton(page)).toHaveAccessibleName("Due, Add due date");
    await expect(anyDate(page)).toHaveCount(0);
  });
});

test("a task that could not be added keeps its date for the next try, and can still be kept as text", async ({
  page,
  signedInUser,
}) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await openInboxAt(page, signedInUser.id);
  await addTasks(page, "Saved");
  await waitForSaves(page);
  await failSaves(page);
  await quickAdd(page).fill("Send report tomorrow");
  await quickAdd(page).press("Enter");
  const alert = page.getByRole("alert").filter({ hasText: "Could not add “Send report”." });
  await expect(alert).toBeVisible();
  await expect(titlesOf(page)).toHaveText(["Saved"]);
  await expect(keepButton(page)).toHaveCount(0);

  await allowSaves(page);
  await alert.getByRole("button", { name: "Try again" }).click();
  await expectDue(page, "Send report", "Tomorrow");
  await keepButton(page).click();
  await expect(titlesOf(page)).toHaveText(["Send report tomorrow", "Saved"]);
  await waitForSaves(page);
  await page.reload();
  await expect(titlesOf(page)).toHaveText(["Send report tomorrow", "Saved"]);
});

test("“Keep as text” does not replace a newer title", async ({ page, context, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await quickAdd(page).fill("Send report tomorrow");
  await quickAdd(page).press("Enter");
  // The message stays while the pointer is on it.
  await keepButton(page).hover();
  await waitForSaves(page);

  const other = await context.newPage();
  await openInbox(other);
  await titleIn(other, "Send report").click();
  const title = detail(other).getByRole("textbox", { name: "Task title" });
  await title.fill("Send it");
  await title.press("Enter");
  await expect(titleIn(other, "Send it")).toBeVisible();
  await waitForSaves(other);
  await other.close();

  await keepButton(page).click();
  await expect(page.getByText("Could not keep as text. Please edit the task.")).toBeVisible({ timeout: 20_000 });
  await expectDue(page, HAS_COPY ? "Send it" : "Send report", "Tomorrow");
  await page.reload();
  await expectDue(page, "Send it", "Tomorrow");
});

test("a date typed before the page is ready is found too", async ({ page, signedInUser }) => {
  const release = await holdScripts(page);
  await openInboxAt(page, signedInUser.id, NOON, "commit");
  await quickAdd(page).fill("Send report tomorrow");
  await quickAdd(page).press("Enter");
  release();
  await expectDue(page, "Send report", "Tomorrow");
  await expect(quickAdd(page)).toHaveValue("");
});
