import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures/auth";
import { BROWSER, chooseChangeDate, dueButton, openInboxAt, picker, pickerButton, pickerField, savePicker } from "./fixtures/dates";
import { addTasks, detail, openInbox, openTasks, PHONE, titleIn, waitForSaves, HAS_COPY, TABS_AGREE } from "./fixtures/tasks";

test.use(BROWSER);
// Changes are saved one at a time, and in CI each can take over a second.
test.describe.configure({ timeout: 90_000 });

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

/** Where the focus ring of a title with a date ends. */
const ringEnd = (button: Locator) =>
  button.evaluate((element) => element.getBoundingClientRect().x + parseFloat(getComputedStyle(element, "::after").width));

test.describe(PHONE.name, () => {
  test.use(PHONE.use);

  test("in a narrow row, the line below the title has room for the date and the context", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await addTasks(page, "Send the report to everyone");
    await chooseChangeDate(page, "Send the report to everyone");
    await pickerField(page, "Due date").fill("2027-03-04");
    await pickerButton(page, "+ Add time").click();
    await pickerField(page, "Time").fill("09:00");
    await savePicker(page);
    await titleIn(page, "Send the report to everyone").click();
    await detail(page).getByRole("combobox", { name: "Priority" }).selectOption("High");
    await waitForSaves(page);

    await page.goto("/app");
    const row = openTasks(page).getByRole("listitem");
    await expect(row).toContainText("High");
    const pill = await row.getByText("High").boundingBox();
    if (!pill) throw new Error("It is not on the page");
    expect(await ringEnd(titleIn(page, "Send the report to everyone"))).toBeCloseTo(pill.x + pill.width, 0);

    await page.goto("/app/search?q=report");
    const result = page.getByRole("list", { name: "Search results" }).getByRole("listitem");
    const button = result.getByRole("button", { name: "Send the report to everyone", exact: true });
    await expect(button).toHaveAccessibleDescription("Due: Overdue · Today, 09:00 Inbox", { timeout: 20_000 });
    await expect(result).toContainText("High");
    const context = result.getByText("Inbox", { exact: true });
    expect(await context.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
    const [line, menu] = await Promise.all([
      context.boundingBox(),
      result.getByRole("button", { name: /^Actions for/ }).boundingBox(),
    ]);
    if (!line || !menu) throw new Error("They are not on the page");
    expect(line.width).toBeGreaterThan(20);
    expect(line.x + line.width).toBeLessThanOrEqual(menu.x);
    // The focus ring goes around the whole line.
    const end = await ringEnd(button);
    expect(end).toBeGreaterThanOrEqual(line.x + line.width);
    expect(end).toBeLessThanOrEqual(menu.x);
  });
});

test("a subtask has no date of its own", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await addTasks(page, "Trip");
  await titleIn(page, "Trip").click();
  await expect(dueButton(page)).toBeVisible();
  const field = detail(page).getByRole("textbox", { name: "Add a subtask" });
  await field.fill("Book hotel");
  await field.press("Enter");
  await waitForSaves(page);
  await detail(page).getByRole("button", { name: "Actions for Book hotel", exact: true }).click();
  await expect(page.getByRole("menuitem").first()).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Change date…" })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await detail(page).getByRole("button", { name: "Book hotel", exact: true }).click();
  await expect(detail(page).getByRole("textbox", { name: "Task title" })).toHaveValue("Book hotel");
  await expect(dueButton(page)).toHaveCount(0);

  await page.goto("/app/search?q=hotel");
  await page.getByRole("button", { name: "Actions for Book hotel", exact: true }).click();
  await expect(page.getByRole("menuitem").first()).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Change date…" })).toHaveCount(0);
});

test("a date for a task that is gone is not said to be saved, and cannot be removed while it is saved", async ({
  page,
  context,
  signedInUser,
}) => {
  test.skip(HAS_COPY, TABS_AGREE);
  await openInboxAt(page, signedInUser.id);
  await addTasks(page, "Send report");
  await chooseChangeDate(page, "Send report");
  await pickerButton(page, "Tomorrow").click();
  await savePicker(page);
  await waitForSaves(page);

  const other = await context.newPage();
  await openInbox(other);
  await other.getByRole("button", { name: "Actions for Send report" }).click();
  await other.getByRole("menuitem", { name: "Delete" }).click();
  await expect(titleIn(other, "Send report")).toHaveCount(0);
  await waitForSaves(other);
  await other.close();

  await chooseChangeDate(page, "Send report");
  await pickerButton(page, "Next week").click();
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/app", async (route) => {
    if (route.request().method() === "POST") await released;
    await route.continue();
  });
  await pickerButton(page, "Save").click();
  await expect(pickerButton(page, "Remove")).toHaveAttribute("aria-disabled", "true");
  await pickerButton(page, "Remove").click({ force: true });
  await expect(picker(page)).toBeVisible();
  release();
  await expect(picker(page)).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole("alert").filter({ hasText: "That task no longer exists." })).toBeVisible();
  await expect(titleIn(page, "Send report")).toHaveCount(0);
  await expect(page.getByText(/^Due date of .*8 Mar/)).toHaveCount(0);
});
