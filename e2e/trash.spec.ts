import type { Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createDb } from "@/lib/db/client";
import { parseEnv } from "@/lib/env";
import { tasks } from "@/modules/tasks/db/schema";
import { expect as baseExpect, test } from "./fixtures/auth";
import { addTasks, allowSaves, detail, failSaves, openInbox, openTasks, PHONE, SCREENS, seedInbox, titleIn, titlesOf, waitForSaves, HAS_COPY, NO_REQUEST } from "./fixtures/tasks";

// Changes are saved one at a time, and what the trash or an undo shows comes after all of them. In CI, far from the
// database, each takes over a second.
const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });

const undoButton = (page: Page) => page.getByRole("button", { name: "Undo", exact: true });
const items = (page: Page) => page.getByRole("list", { name: "Deleted items" }).getByRole("listitem");
const itemButton = (page: Page, action: "Restore" | "Delete for good", name: string) =>
  page.getByRole("button", { name: `${action} ${name}`, exact: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });

async function choose(page: Page, menu: string, action: string) {
  await page.getByRole("button", { name: menu, exact: true }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

const deleteTask = (page: Page, title: string) => choose(page, `Actions for ${title}`, "Delete");

async function openSidebar(page: Page) {
  const button = page.getByRole("button", { name: "Open navigation" });
  if (await button.isVisible()) await button.click();
}

async function goTo(page: Page, name: string) {
  await openSidebar(page);
  await page.getByRole("link", { name, exact: true }).click();
  await expect(heading(page, name)).toBeVisible();
}

async function addList(page: Page, name: string) {
  await openSidebar(page);
  await page.getByRole("button", { name: "New list" }).click();
  await page.getByRole("textbox", { name: "List name" }).fill(name);
  await page.keyboard.press("Enter");
  await expect(heading(page, name)).toBeVisible();
}

test.beforeEach(async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openInbox(page);
});

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("deletes a task with the keyboard, undoes that, and restores it from the trash", async ({ page }) => {
      await addTasks(page, "C", "B", "A");
      await page.getByRole("button", { name: "Actions for B" }).press("Enter");
      await expect(page.getByRole("menuitem").first()).toBeFocused();
      await page.keyboard.press("End");
      await page.keyboard.press("Enter");
      await expect(titlesOf(page)).toHaveText(["A", "C"]);
      await expect(titleIn(page, "C")).toBeFocused();
      await expect(page.getByRole("status").getByText("Moved “B” to Trash.")).toBeVisible();

      await undoButton(page).press("Enter");
      await expect(titlesOf(page)).toHaveText(["A", "B", "C"]);
      await expect(undoButton(page)).toHaveCount(0);
      await expect(page.locator("#main-content")).toBeFocused();

      // Straight to the trash, without waiting for the save.
      await deleteTask(page, "B");
      await goTo(page, "Trash");
      await expect(page).toHaveTitle("Trash — Daybook");
      await expect(items(page)).toHaveText([/^B.*Deleted today · Inbox/]);
      await expect(undoButton(page)).toHaveCount(0);
      await itemButton(page, "Restore", "B").press("Enter");
      await expect(page.getByText("Trash is empty.").first()).toBeVisible();
      await expect(heading(page, "Trash")).toBeFocused();
      await expect(page.getByRole("status").filter({ hasText: "Restored “B”." })).toHaveCount(1);

      await goTo(page, "Inbox");
      await expect(titlesOf(page)).toHaveText(["A", "B", "C"]);
      await waitForSaves(page);
      await page.reload();
      await expect(titlesOf(page)).toHaveText(["A", "B", "C"]);
    });
  });
}

test.describe(PHONE.name, () => {
  test.use(PHONE.use);

  test("deletes for good and empties the trash, each after a question", async ({ page }) => {
    await addTasks(page, "D", "C", "B", "A");
    for (const title of ["A", "B", "C"]) await deleteTask(page, title);
    await goTo(page, "Trash");
    await expect(items(page)).toHaveText([/^C/, /^B/, /^A/]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(PHONE.use.viewport.width);

    const question = page.getByRole("dialog", { name: "Delete “B” for good?" });
    await itemButton(page, "Delete for good", "B").click();
    await expect(question).toContainText("This cannot be undone.");
    await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(items(page)).toHaveCount(3);
    await expect(itemButton(page, "Delete for good", "B")).toBeFocused();
    await page.keyboard.press("Enter");
    await question.getByRole("button", { name: "Delete for good" }).click();
    await expect(items(page)).toHaveText([/^C/, /^A/]);
    await expect(itemButton(page, "Restore", "A")).toBeFocused();

    await page.getByRole("button", { name: "Empty trash" }).click();
    const emptying = page.getByRole("dialog", { name: "Empty trash?" });
    await expect(emptying).toContainText("This cannot be undone.");
    await emptying.getByRole("button", { name: "Empty trash" }).click();
    await expect(page.getByText("Deleted tasks and lists will appear here.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Empty trash" })).toHaveCount(0);
    await expect(heading(page, "Trash")).toBeFocused();

    await waitForSaves(page);
    await page.reload();
    await expect(page.getByText("Deleted tasks and lists will appear here.")).toBeVisible();
    await goTo(page, "Inbox");
    await expect(titlesOf(page)).toHaveText(["D"]);
  });

  test("deletes the open list, undoes that, and restores it from the trash", async ({ page }) => {
    await addList(page, "Work");
    await addTasks(page, "Two", "One");
    await deleteTask(page, "Two");
    const work = page.getByRole("link", { name: "Work", exact: true });

    await choose(page, "Actions for this list, Work", "Delete list");
    await expect(heading(page, "Inbox")).toBeVisible();
    await expect(page).toHaveURL("/app");
    await expect(page.locator("#main-content")).toBeFocused();
    await expect(page.getByRole("status").getByText("Moved list “Work” to Trash.")).toBeVisible();
    await openSidebar(page);
    await expect(work).toHaveCount(0);
    // The drawer is open, and the message can be used all the same.
    await undoButton(page).click();
    await expect(work).toBeVisible();

    await choose(page, "Actions for list Work", "Delete list");
    await expect(work).toHaveCount(0);
    await page.getByRole("link", { name: "Trash", exact: true }).click();
    await expect(items(page)).toHaveText([/^WorkList.*Includes 1 task/, /^Two.*Will restore to Inbox/]);
    await itemButton(page, "Restore", "Work").click();
    await expect(items(page)).toHaveText([/^Two.*Deleted today · Work/]);
    await expect(itemButton(page, "Restore", "Two")).toBeFocused();
    await goTo(page, "Work");
    await expect(titlesOf(page)).toHaveText(["One"]);
  });
});

test("a task that could not be deleted comes back, and says so", async ({ page }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await addTasks(page, "B", "A");
  await waitForSaves(page);
  await failSaves(page);
  await deleteTask(page, "A");
  await expect(page.getByRole("alert").filter({ hasText: "Could not delete “A”. Please try again." })).toBeVisible();
  await expect(titlesOf(page)).toHaveText(["A", "B"]);
  await expect(undoButton(page)).toHaveCount(0);

  await allowSaves(page);
  await deleteTask(page, "A");
  await expect(titlesOf(page)).toHaveText(["B"]);
});

test("an undo, a restore and a delete for good that fail leave the task in the trash", async ({ page }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await addTasks(page, "A");
  await deleteTask(page, "A");
  await waitForSaves(page);
  await failSaves(page);
  await undoButton(page).click();
  await expect(page.getByRole("alert").getByText("Could not restore “A”. It is in the Trash.")).toBeVisible();
  await expect(openTasks(page)).toHaveCount(0);

  await goTo(page, "Trash");
  await itemButton(page, "Restore", "A").click();
  const failed = page.getByRole("alert").filter({ hasText: "Could not complete that action. Please try again." });
  await expect(failed).toBeVisible();
  await expect(items(page)).toHaveCount(1);
  await itemButton(page, "Delete for good", "A").click();
  const question = page.getByRole("dialog");
  await expect(failed).toHaveCount(0);
  await question.getByRole("button", { name: "Delete for good" }).click();
  await expect(question.getByRole("alert")).toBeVisible();

  // The server does it this time, and only the answer is lost. Trying again after that is no error.
  await allowSaves(page);
  await failSaves(page, { afterSaving: true });
  await question.getByRole("button", { name: "Delete for good" }).click();
  await expect(question.getByRole("button", { name: "Delete for good" })).not.toHaveAttribute("aria-busy");
  await allowSaves(page);
  await question.getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByText("Deleted tasks and lists will appear here.")).toBeVisible();
});

test("deletes subtasks and the open task from the detail, and keeps notes typed just before", async ({ page }) => {
  await addTasks(page, "Other", "Trip");
  await titleIn(page, "Trip").click();
  for (const title of ["Book", "Pack"]) {
    await detail(page).getByRole("textbox", { name: "Add a subtask" }).fill(title);
    await page.keyboard.press("Enter");
  }
  await deleteTask(page, "Book");
  await expect(detail(page).getByRole("heading", { name: "Subtasks" })).toHaveText("Subtasks(0/1)");
  await expect(detail(page).getByRole("button", { name: "Pack", exact: true })).toBeFocused();
  await undoButton(page).click();
  await expect(detail(page).getByRole("heading", { name: "Subtasks" })).toHaveText("Subtasks(0/2)");

  await detail(page).getByRole("textbox", { name: "Notes" }).fill("Passport");
  await detail(page).getByRole("button", { name: "Delete task" }).click();
  await expect(detail(page)).toHaveCount(0);
  await expect(page).toHaveURL("/app");
  await expect(titlesOf(page)).toHaveText(["Other"]);
  await expect(titleIn(page, "Other")).toBeFocused();
  await undoButton(page).click();
  await titleIn(page, "Trip").click();
  await expect(detail(page).getByRole("textbox", { name: "Notes" })).toHaveValue("Passport");
  await expect(detail(page).getByRole("heading", { name: "Subtasks" })).toHaveText("Subtasks(0/2)");
  await expect(page.getByRole("alert").filter({ hasText: /./ })).toHaveCount(0);
});

test("the message with Undo stays while it has the focus, and then goes by itself", async ({ page }) => {
  await addTasks(page, "A");
  await page.clock.install();
  await deleteTask(page, "A");
  await undoButton(page).focus();
  await page.clock.runFor(20_000);
  await expect(undoButton(page)).toBeVisible();
  await undoButton(page).blur();
  await page.mouse.move(0, 0);
  await page.clock.runFor(8_100);
  await expect(undoButton(page)).toHaveCount(0);
});

test("a long trash loads in pages, and shows every item once", async ({ page, signedInUser }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await seedInbox(signedInUser.id, { open: 120, completed: 0 });
  const db = createDb(parseEnv(process.env).DATABASE_URL);
  await db
    .update(tasks)
    .set({ deletedAt: new Date(), deletionId: tasks.id })
    .where(eq(tasks.userId, signedInUser.id));
  await goTo(page, "Trash");
  await expect(items(page)).toHaveCount(50);
  for (const count of [100, 120]) {
    await items(page).last().scrollIntoViewIfNeeded();
    await expect(items(page)).toHaveCount(count);
  }
});
