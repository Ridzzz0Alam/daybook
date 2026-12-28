import type { Page } from "@playwright/test";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { expect, test } from "./fixtures/auth";
import {
  addTasks,
  allowSaves,
  detail,
  failSaves,
  openInbox,
  openTasks,
  PHONE,
  quickAdd,
  SCREENS,
  titleIn,
  waitForSaves,
  HAS_COPY,
  NO_REQUEST,
} from "./fixtures/tasks";

const field = (page: Page, name: string) => detail(page).getByRole("textbox", { name, exact: true });
const closeButton = (page: Page) => detail(page).getByRole("button", { name: "Close task details" });
/** The buttons with the titles of the subtasks. */
const subtasks = (page: Page) =>
  detail(page).getByRole("list", { name: "Subtasks" }).locator("li > button:first-of-type");

test.beforeEach(async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openInbox(page);
  await addTasks(page, "Other", "Plan trip");
});

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("edits title, priority and notes, which are still there after a reload", async ({ page }) => {
      await titleIn(page, "Plan trip").click();
      await expect(closeButton(page)).toBeFocused();
      await field(page, "Task title").fill("Plan the trip");
      await page.keyboard.press("Enter");
      await detail(page).getByRole("combobox", { name: "Priority" }).selectOption("High");
      // Notes save by themselves, without leaving the field. Changes are saved one at a time, and in CI each can take over a second.
      await field(page, "Notes").fill("Tickets\n  Hotel ");
      await expect(detail(page).getByRole("status").filter({ hasText: /^Sav/ })).toHaveText("Saved.", { timeout: 20_000 });
      await waitForSaves(page);

      await page.reload();
      await expect(field(page, "Task title")).toHaveValue("Plan the trip");
      await expect(field(page, "Notes")).toHaveValue("Tickets\n  Hotel ");
      await expect(detail(page).getByRole("combobox", { name: "Priority" })).toHaveValue("3");
      await closeButton(page).click();
      await expect(detail(page)).toHaveCount(0);
      await expect(openTasks(page).getByRole("listitem").first()).toContainText("Priority: High");
      await expect(titleIn(page, "Plan the trip")).toBeFocused();
    });

    test("closes with Escape and with Back, and covers the list only on small screens", async ({ page }) => {
      const isSmall = screen.use.viewport.width < 1024;
      await titleIn(page, "Plan trip").press("Enter");
      await expect(closeButton(page)).toBeFocused();
      await expect(page.getByRole("dialog", { name: "Task details" })).toHaveCount(isSmall ? 1 : 0);
      // What it covers takes no focus: the list, and the bar at the top.
      await expect(page.locator("[inert]").filter({ has: quickAdd(page) })).toHaveCount(isSmall ? 1 : 0);
      await expect(page.locator("header")).toHaveJSProperty("inert", isSmall);
      await page.keyboard.press("Escape");
      await expect(detail(page)).toHaveCount(0);
      await expect(titleIn(page, "Plan trip")).toBeFocused();

      await titleIn(page, "Other").click();
      await expect(field(page, "Task title")).toHaveValue("Other");
      await page.goBack();
      await expect(detail(page)).toHaveCount(0);
      await expect(page).toHaveURL("/app");
      await expect(titleIn(page, "Other")).toBeFocused();
    });
  });
}

test.describe(PHONE.name, () => {
  test.use(PHONE.use);

  test("adds, opens and completes subtasks", async ({ page }) => {
    await titleIn(page, "Plan trip").click();
    const add = field(page, "Add a subtask");
    for (const title of ["Book", "Pack", "Go"]) {
      await add.fill(title);
      await add.press("Enter");
      await expect(add).toBeFocused();
    }
    await expect(subtasks(page)).toHaveText(["Book", "Pack", "Go"]);
    await detail(page).getByRole("checkbox", { name: "Complete Book" }).click();
    await expect(detail(page).getByRole("heading", { name: "Subtasks" })).toHaveText("Subtasks(1/3)");

    await detail(page).getByRole("button", { name: "Pack", exact: true }).click();
    await expect(field(page, "Task title")).toHaveValue("Pack");
    await expect(add).toHaveCount(0);
    await expect(detail(page).getByRole("combobox", { name: "List" })).toHaveCount(0);
    await field(page, "Notes").fill("Warm clothes");
    await detail(page).getByRole("button", { name: "Back to Plan trip" }).click();
    await expect(field(page, "Task title")).toHaveValue("Plan trip");

    // Completing the task completes its subtasks. Reopening it does not reopen them.
    await detail(page).getByRole("checkbox", { name: "Complete Plan trip" }).click();
    await expect(detail(page).getByRole("checkbox", { name: /^Reopen/ })).toHaveCount(4);
    await detail(page).getByRole("checkbox", { name: "Reopen Plan trip" }).click();
    await waitForSaves(page);
    await page.reload();
    await expect(detail(page).getByRole("checkbox", { name: /^Reopen/ })).toHaveCount(3);
    await expect(detail(page).getByRole("checkbox", { name: "Complete Plan trip" })).toBeVisible();
    await closeButton(page).click();
    await expect(openTasks(page).getByRole("listitem").first()).toContainText("3 of 3 subtasks completed");
  });
});

test("moves a task to another list with its subtasks", async ({ page }) => {
  await page.getByRole("button", { name: "New list" }).click();
  await page.getByRole("textbox", { name: "List name" }).fill("Work");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Work" })).toBeVisible({ timeout: 20_000 });
  await addTasks(page, "Goes");
  await titleIn(page, "Goes").click();
  await field(page, "Add a subtask").fill("Too");
  await page.keyboard.press("Enter");
  // Next.js keeps the page of a list in the document for a while after leaving it, with the task that is open there.
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await titleIn(page, "Other").click();
  await detail(page).getByText("Notes", { exact: true }).filter({ visible: true }).click();
  await expect(field(page, "Notes")).toBeFocused();
  await page.getByRole("link", { name: "Work", exact: true }).click();
  await titleIn(page, "Goes").click();
  await detail(page).getByRole("combobox", { name: "List" }).selectOption("Inbox");
  await expect(openTasks(page)).toHaveCount(0);
  await waitForSaves(page);

  await page.goto("/app");
  await expect(openTasks(page).getByRole("listitem").first()).toContainText("Goes");
  await titleIn(page, "Goes").click();
  await expect(subtasks(page)).toHaveText(["Too"]);
});

test("a text that is refused stays in its field, keeps the detail open, and is not stored", async ({ page }) => {
  await titleIn(page, "Plan trip").click();
  await field(page, "Task title").fill("  ");
  await page.keyboard.press("Enter");
  await expect(detail(page).getByRole("alert")).toHaveText("Title must be between 1 and 500 characters.");
  await closeButton(page).click();
  await expect(field(page, "Task title")).toHaveValue("  ");
  await field(page, "Task title").fill("Plan trip");
  await page.keyboard.press("Enter");
  await expect(detail(page).getByRole("alert")).toHaveCount(0);

  const long = "n".repeat(20_001);
  await field(page, "Notes").fill(long);
  await expect(detail(page).getByRole("alert")).toHaveText("Notes must be at most 20,000 characters.");
  await expect(field(page, "Notes")).toHaveValue(long);
  await field(page, "Notes").fill("Short");
  await expect(detail(page).getByRole("status").filter({ hasText: /^Sav/ })).toHaveText("Saved.");
  await closeButton(page).click();
  await expect(detail(page)).toHaveCount(0);
});

test("notes that could not be saved stay, and can be tried again", async ({ page }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await titleIn(page, "Plan trip").click();
  await expect(field(page, "Notes")).toBeVisible();
  await waitForSaves(page);
  await failSaves(page);
  await field(page, "Notes").fill("Important");
  await closeButton(page).click();
  const alert = detail(page).getByRole("alert");
  await expect(alert).toContainText("Could not save change. Please try again.");
  await expect(field(page, "Notes")).toHaveValue("Important");

  // Another task opens at once. The text is not lost, and the list says so.
  await titleIn(page, "Other").click();
  await expect(field(page, "Task title")).toHaveValue("Other");
  await expect(page.getByRole("alert").filter({ hasText: "Could not save “Plan trip”." })).toBeVisible();
  await titleIn(page, "Plan trip").click();
  await expect(field(page, "Notes")).toHaveValue("Important");

  await allowSaves(page);
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(detail(page).getByRole("status").filter({ hasText: /^Sav/ })).toHaveText("Saved.");
  await waitForSaves(page);
  await page.reload();
  await expect(field(page, "Notes")).toHaveValue("Important");
});

test("details that cannot be loaded can be tried again", async ({ page }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await waitForSaves(page);
  await page.route("**/api/web/tasks/*", (route) => route.fulfill({ status: 500, body: "" }));
  await titleIn(page, "Plan trip").click();
  await expect(detail(page).getByRole("alert")).toContainText("Could not load task details.");
  await expect(field(page, "Task title")).toHaveValue("Plan trip");

  await page.unroute("**/api/web/tasks/*");
  await detail(page).getByRole("button", { name: "Try again" }).click();
  await expect(field(page, "Notes")).toBeVisible();
});

test("a task that is not there says so", async ({ page }) => {
  for (const id of [uuidv7(), "nonsense"]) {
    await page.goto(`/app?task=${id}`);
    await expect(detail(page).getByRole("alert")).toHaveText("This task is no longer available.");
    await detail(page).getByRole("button", { name: "Close", exact: true }).click();
    await expect(page).toHaveURL("/app");
  }
});
