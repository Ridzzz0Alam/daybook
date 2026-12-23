import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/auth";
import {
  cardsOf,
  cardTitles,
  columnNames,
  columnOf,
  handle,
  openBoard,
  says,
  SLOW,
  viewButton,
} from "./fixtures/board";
import { addTasks, detail, openInbox, openTasks, SCREENS, titlesOf, waitForSaves } from "./fixtures/tasks";

async function chooseAction(page: Page, label: string, action: string) {
  await page.getByRole("button", { name: `Actions for ${label}`, exact: true }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

async function addColumn(page: Page, name: string) {
  await page.getByRole("button", { name: "+ Add column" }).click();
  await page.getByRole("textbox", { name: "Column name" }).fill(name);
  await page.keyboard.press("Enter");
  await expect(columnOf(page, name)).toBeVisible(SLOW);
}

const noPageOverflow = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test.beforeEach(async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openInbox(page);
  await expect(page.getByText("Type a title above and press Enter to add your first task.")).toBeVisible();
});

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("shows a list as a board, and remembers that", async ({ page }) => {
      await addTasks(page, "B", "A");
      await viewButton(page, "Board").click();
      await expect(viewButton(page, "Board")).toHaveAttribute("aria-pressed", "true");
      await expect(cardTitles(page, "No column")).toHaveText(["A", "B"], SLOW);
      await expect(page.getByRole("textbox", { name: "Add a task", exact: true })).toHaveCount(0);
      await noPageOverflow(page);
      await waitForSaves(page);
      await page.reload();
      await expect(cardTitles(page, "No column")).toHaveText(["A", "B"], SLOW);

      await viewButton(page, "List").click();
      await expect(titlesOf(page)).toHaveText(["A", "B"], SLOW);
      await waitForSaves(page);
      await page.reload();
      await expect(titlesOf(page)).toHaveText(["A", "B"], SLOW);
    });

    test("adds, renames, moves and deletes columns, and keeps the tasks of a deleted one", async ({ page, signedInUser }) => {
      await openBoard(page, signedInUser.id, { "No column": 1 });
      await addColumn(page, "Doing");
      await expect(page.getByRole("button", { name: "+ Add column" })).toBeFocused();
      await addColumn(page, "Done");
      await expect(columnNames(page)).toHaveText(["No column", "Doing", "Done"]);
      await expect(page.getByRole("button", { name: "Actions for column No column" })).toHaveCount(0);

      await chooseAction(page, "column Done", "Move left");
      await expect(columnNames(page)).toHaveText(["No column", "Done", "Doing"], SLOW);

      await chooseAction(page, "column Doing", "Rename column");
      const name = page.getByRole("textbox", { name: "Column name" });
      await name.fill("  ");
      await name.press("Enter");
      await expect(page.getByRole("alert").filter({ hasText: "Name must be between 1 and 100 characters." })).toBeVisible(SLOW);
      await name.fill("Busy");
      await name.press("Enter");
      await expect(columnNames(page)).toHaveText(["No column", "Done", "Busy"], SLOW);
      await expect(page.getByRole("button", { name: "Actions for column Busy" })).toBeFocused();

      const add = columnOf(page, "Busy").getByRole("button", { name: "+ Add task" });
      await add.click();
      const field = page.getByRole("textbox", { name: "Add a task to Busy" });
      for (const title of ["One", "Two"]) {
        await field.fill(title);
        await field.press("Enter");
      }
      await expect(cardTitles(page, "Busy")).toHaveText(["One", "Two"]);
      await expect(field).toBeFocused();
      await field.press("Escape");
      await expect(add).toBeFocused();
      await waitForSaves(page);

      await chooseAction(page, "column Busy", "Delete column");
      const dialog = page.getByRole("dialog", { name: "Delete column “Busy”?" });
      await expect(dialog).toContainText("Its tasks will be kept and moved to No column.");
      await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
      await dialog.getByRole("button", { name: "Delete column" }).click();
      await expect(columnNames(page)).toHaveText(["No column", "Done"], SLOW);
      await expect(cardTitles(page, "No column")).toHaveText(["No column 1", "One", "Two"]);
      await page.reload();
      await expect(columnNames(page)).toHaveText(["No column", "Done"], SLOW);
      await expect(cardTitles(page, "No column")).toHaveText(["No column 1", "One", "Two"]);
    });

    test("moves a card with the keyboard only, to every column, and says each step", async ({ page, signedInUser }) => {
      await openBoard(page, signedInUser.id, { "No column": 2, Doing: 2, Empty: 0, Last: 1 });
      await handle(page, "No column 1").focus();
      await page.keyboard.press("Space");
      await says(page, "Picked up No column 1. Position 1 of 2 in No column. Use arrow keys to move, Space to drop, Escape to cancel.");
      await page.keyboard.press("ArrowDown");
      await says(page, "No column 1 moved to position 2 of 2.");
      await page.keyboard.press("Escape");
      await says(page, "Move cancelled. No column 1 returned to position 1 in No column.");

      await page.keyboard.press("Space");
      await says(page, "Picked up No column 1. Position 1 of 2 in No column. Use arrow keys to move, Space to drop, Escape to cancel.");
      for (const place of ["Doing, position 1 of 3", "Empty, position 1 of 1", "Last, position 1 of 2"]) {
        await page.keyboard.press("ArrowRight");
        await says(page, `No column 1 moved to ${place}.`);
        // The column is scrolled into view, and the card with it.
        await expect(page.locator("[data-lifted]")).toBeInViewport({ ratio: 0.9 });
      }
      await page.keyboard.press("ArrowLeft");
      await says(page, "No column 1 moved to Empty, position 1 of 1.");
      await page.keyboard.press("Enter");
      await says(page, "Dropped No column 1 at Empty, position 1 of 1.");
      await expect(cardTitles(page, "Empty")).toHaveText(["No column 1"]);
      await expect(handle(page, "No column 1")).toBeFocused();

      await waitForSaves(page);
      await page.reload();
      await expect(cardTitles(page, "Empty")).toHaveText(["No column 1"], SLOW);
      await expect(cardTitles(page, "No column")).toHaveText(["No column 2"]);
    });

    test("moves a card from its menu and from the task detail", async ({ page, signedInUser }) => {
      await openBoard(page, signedInUser.id, { "No column": 2, Doing: 2 });
      await chooseAction(page, "No column 1", "Move down");
      await expect(cardTitles(page, "No column")).toHaveText(["No column 2", "No column 1"]);
      await chooseAction(page, "No column 2", "Move to column…");
      await page.getByRole("dialog").getByLabel("Column").selectOption("Doing");
      await page.getByRole("dialog").getByRole("button", { name: "Move" }).click();
      // It keeps its place in the list, which is after the first card there.
      await expect(cardTitles(page, "Doing")).toHaveText(["Doing 1", "No column 2", "Doing 2"]);

      await cardTitles(page, "No column").getByText("No column 1").click();
      const column = detail(page).getByLabel("Column", { exact: true });
      await expect(column).toHaveValue("");
      await column.selectOption("Doing");
      await waitForSaves(page);
      await page.reload();
      await expect(detail(page).getByLabel("Column", { exact: true }).locator("option:checked")).toHaveText("Doing", SLOW);
      await detail(page).getByRole("button", { name: "Close task details" }).click();
      await expect(cardTitles(page, "Doing")).toHaveCount(4);
      await expect(cardsOf(page, "No column")).toHaveCount(0);
    });
  });
}

test("shows the tags of a card, and keeps them in another column", async ({ page, signedInUser }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openBoard(page, signedInUser.id, { "No column": 1, Doing: 1 });
  await cardTitles(page, "No column").click();
  const addTag = detail(page).getByRole("combobox", { name: "Add tag" });
  for (const name of ["home", "a-very-long-tag-name-that-does-not-fit", "garden"]) {
    await addTag.fill(name);
    await addTag.press("Enter");
    await expect(detail(page).getByRole("list", { name: "Tags of this task" })).toContainText(name, SLOW);
  }
  await detail(page).getByRole("button", { name: "Close task details" }).click();
  await expect(cardsOf(page, "No column")).toContainText("Tags: #a-very-long-tag-name-that-does-not-fit, #garden, #home");
  await expect(cardsOf(page, "No column")).toContainText("+2");

  await chooseAction(page, "No column 1", "Move to column…");
  await page.getByRole("dialog").getByLabel("Column").selectOption("Doing");
  await page.getByRole("dialog").getByRole("button", { name: "Move" }).click();
  const moved = cardsOf(page, "Doing").filter({ hasText: "No column 1" });
  await expect(moved).toContainText("#garden");
  await waitForSaves(page);
  await page.reload();
  await expect(moved).toContainText("#garden", SLOW);
  await noPageOverflow(page);
});

test("completing a card takes it off the board, and it comes back to its column", async ({ page, signedInUser }) => {
  await openBoard(page, signedInUser.id, { "No column": 0, Doing: 2 });
  await page.getByRole("checkbox", { name: "Complete Doing 1", exact: true }).click();
  await expect(cardTitles(page, "Doing")).toHaveText(["Doing 2"]);
  await page.getByRole("button", { name: "Completed (1)" }).click();
  await page.getByRole("checkbox", { name: "Reopen Doing 1", exact: true }).click();
  await expect(cardTitles(page, "Doing")).toHaveText(["Doing 1", "Doing 2"]);
  await viewButton(page, "List").click();
  await expect(openTasks(page).getByRole("listitem")).toHaveCount(2, SLOW);
});
