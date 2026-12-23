import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/auth";
import {
  announcement,
  cardsOf,
  cardTitles,
  centreOf,
  columnNames,
  columnOf,
  handle,
  seedBoard,
  SLOW,
  viewButton,
} from "./fixtures/board";
import { addTasks, allowSaves, detail, failSaves, openInbox, openTasks, SCREENS, titlesOf, waitForSaves } from "./fixtures/tasks";

const board = (page: Page) => page.locator("[data-board]");
const says = (page: Page, message: string) => expect(announcement(page, message)).toHaveText(message);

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

async function openBoard(page: Page, userId: string, counts: Record<string, number>) {
  await seedBoard(userId, counts);
  await page.reload();
  await expect(columnOf(page, "No column")).toBeVisible(SLOW);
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
      await expect(cardTitles(page, "No column")).toHaveText(["No column 2"]);
      await expect(handle(page, "No column 1")).toBeFocused();

      await waitForSaves(page);
      await page.reload();
      await expect(cardTitles(page, "Empty")).toHaveText(["No column 1"], SLOW);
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

test.describe("by mouse", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  /** Picks up a card by its handle and holds it over the middle of `over`. */
  async function holdOver(page: Page, title: string, over: { x: number; y: number }) {
    const from = await centreOf(handle(page, title));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    // The library goes by the middle of the card, which is held at its left.
    await page.mouse.move(over.x - 110, over.y, { steps: 15 });
  }

  test("changes column and place in one save, and keeps both after a reload", async ({ page, signedInUser }) => {
    await openBoard(page, signedInUser.id, { "No column": 2, Doing: 3, Empty: 0 });
    const saves: string[] = [];
    page.on("request", (request) => request.method() === "POST" && saves.push(request.url()));

    await holdOver(page, "No column 1", await centreOf(cardsOf(page, "Doing").nth(1)));
    await says(page, "No column 1 moved to Doing, position 2 of 4.");
    await expect(page.locator("[data-drop-line]")).toBeVisible();
    await page.mouse.up();
    await expect(cardTitles(page, "Doing")).toHaveText(["Doing 1", "No column 1", "Doing 2", "Doing 3"]);
    await expect(columnOf(page, "Doing")).toContainText("4 open tasks");
    await waitForSaves(page);
    expect(saves).toHaveLength(1);

    await holdOver(page, "Doing 3", await centreOf(columnOf(page, "Empty")));
    await says(page, "Doing 3 moved to Empty, position 1 of 1.");
    await page.mouse.up();
    await expect(cardTitles(page, "Empty")).toHaveText(["Doing 3"]);

    await waitForSaves(page);
    await page.reload();
    await expect(cardTitles(page, "Doing")).toHaveText(["Doing 1", "No column 1", "Doing 2"], SLOW);
    await expect(cardTitles(page, "Empty")).toHaveText(["Doing 3"]);
  });

  test("a move that could not be saved goes back to its column and place, with a message", async ({ page, signedInUser }) => {
    await openBoard(page, signedInUser.id, { "No column": 2, Doing: 1 });
    await failSaves(page);
    await holdOver(page, "No column 1", await centreOf(cardsOf(page, "Doing").first()));
    await says(page, "No column 1 moved to Doing, position 1 of 2.");
    await page.mouse.up();
    await expect(
      page.getByRole("alert").filter({ hasText: "Could not move No column 1. Returned to its previous position." }),
    ).toBeVisible(SLOW);
    await expect(cardTitles(page, "No column")).toHaveText(["No column 1", "No column 2"]);
    await expect(cardTitles(page, "Doing")).toHaveText(["Doing 1"]);

    // The view goes back in the same way.
    await viewButton(page, "List").click();
    await expect(page.getByRole("alert").filter({ hasText: "Could not save change. Please try again." })).toBeVisible(SLOW);
    await expect(viewButton(page, "Board")).toHaveAttribute("aria-pressed", "true");
    await allowSaves(page);
  });

  test("scrolls sideways while a card is held at the edge", async ({ page, signedInUser }) => {
    await openBoard(page, signedInUser.id, { "No column": 1, A: 1, B: 1, C: 1, D: 1, E: 1, F: 0 });
    const from = await centreOf(handle(page, "No column 1"));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(1270, from.y, { steps: 15 });
    await expect(columnOf(page, "F")).toBeInViewport({ ratio: 0.9, ...SLOW });
    const target = await centreOf(columnOf(page, "F"));
    await page.mouse.move(target.x - 110, target.y, { steps: 10 });
    await says(page, "No column 1 moved to F, position 1 of 1.");
    await page.mouse.up();
    await expect(cardTitles(page, "F")).toHaveText(["No column 1"]);
  });

  test("a board with 5,000 tasks never has more than 200 cards in the page, and shows each task once", async ({
    page,
    signedInUser,
  }) => {
    test.setTimeout(90_000);
    await openBoard(page, signedInUser.id, { "No column": 4000, A: 700, B: 120, C: 100, D: 80, E: 0 });
    await expect(columnOf(page, "No column")).toContainText("4000 open tasks");
    const result = await board(page).evaluate(async (track) => {
      const seen = new Set<string>();
      let most = 0;
      const last = "B 120";
      for (let step = 0; step < 400 && !seen.has(last); step++) {
        const cards = [...track.querySelectorAll("[data-task]")];
        most = Math.max(most, cards.length);
        for (const card of cards) seen.add(card.querySelector(":scope > button")?.textContent ?? "");
        track.scrollBy(0, 500);
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      return { most, b: [...seen].filter((title) => title.startsWith("B ")).length };
    });
    expect(result.most).toBeLessThanOrEqual(200);
    expect(result.b).toBe(120);
  });

  test("a card added to a long column shows at its end at once", async ({ page, signedInUser }) => {
    await openBoard(page, signedInUser.id, { "No column": 1, Long: 180 });
    await columnOf(page, "Long").getByRole("button", { name: "+ Add task" }).click();
    const field = page.getByRole("textbox", { name: "Add a task to Long" });
    await field.fill("New");
    await field.press("Enter");
    await expect(cardTitles(page, "Long").getByText("New", { exact: true })).toBeInViewport(SLOW);
    await waitForSaves(page);
    await expect(columnOf(page, "Long")).toContainText("181 open tasks");
  });
});

test.describe("on a touch screen", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test("drags a card to the next column by its handle", async ({ page, signedInUser }) => {
    await openBoard(page, signedInUser.id, { "No column": 2, Doing: 1, Later: 0 });
    const from = await centreOf(handle(page, "No column 1"));
    const client = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
      client.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y: from.y }] });

    await touch("touchStart", from.x);
    await expect(announcement(page, "Picked up No column 1.")).toBeAttached();
    for (let step = 1; step <= 10; step++) await touch("touchMove", from.x + ((350 - from.x) * step) / 10);
    // Held at the edge, the board scrolls to the next column.
    await expect
      .poll(async () => {
        await touch("touchMove", 350);
        return board(page).evaluate((element) => element.scrollLeft);
      }, SLOW)
      .toBeGreaterThan(250);
    const target = await centreOf(columnOf(page, "Doing"));
    await touch("touchMove", target.x - 110);
    await expect(announcement(page, "No column 1 moved to Doing, position")).toBeAttached();
    await touch("touchEnd");
    await expect(cardTitles(page, "Doing")).toHaveCount(2);
    await expect(cardTitles(page, "No column")).toHaveText(["No column 2"]);
  });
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
