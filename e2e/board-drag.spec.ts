import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/auth";
import {
  announcement,
  board,
  cardsOf,
  cardTitles,
  centreOf,
  columnOf,
  handle,
  openBoard,
  says,
  SLOW,
  viewButton,
} from "./fixtures/board";
import { allowSaves, failSaves, openInbox, waitForSaves, HAS_COPY, NO_REQUEST } from "./fixtures/tasks";

test.beforeEach(async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openInbox(page);
  await expect(page.getByRole("main").getByText("Type a title above and press Enter to add your first task.")).toBeVisible();
});

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

test("moves a card with the keyboard from far down a long column to short ones", async ({ page, signedInUser }) => {
  await openBoard(page, signedInUser.id, { "No column": 40, Short: 1, Empty: 0 });
  await board(page).evaluate((element) => element.scrollTo(0, 2500));
  await handle(page, "No column 28").focus();
  await page.keyboard.press("Space");
  await expect(announcement(page, "Picked up No column 28.")).toBeAttached();
  await page.keyboard.press("ArrowRight");
  await says(page, "No column 28 moved to Short, position 2 of 2.");
  await expect(page.locator("[data-lifted]")).toBeInViewport({ ratio: 0.9 });
  await page.keyboard.press("ArrowRight");
  await says(page, "No column 28 moved to Empty, position 1 of 1.");
  await page.keyboard.press("ArrowLeft");
  await says(page, "No column 28 moved to Short, position 1 of 2.");
  await page.keyboard.press("Escape");
  // It is far down again, with the focus.
  await expect(handle(page, "No column 28")).toBeFocused();
  await expect(handle(page, "No column 28")).toBeInViewport();
  await expect(page.locator("[data-lifted]")).toHaveCount(0);
});

test("shows the right cards after scrolling before the page's scripts have started", async ({ page, signedInUser }) => {
  await openBoard(page, signedInUser.id, { "No column": 40 });
  let start = () => {};
  const started = new Promise<void>((resolve) => (start = resolve));
  await page.route("**/_next/static/**/*.js", async (route) => {
    await started;
    await route.continue();
  });
  await page.reload({ waitUntil: "commit" });
  await expect(cardTitles(page, "No column").first()).toBeVisible(SLOW);
  await board(page).evaluate((element) => element.scrollTo(0, 2500));
  await expect(cardTitles(page, "No column").getByText("No column 28", { exact: true })).toHaveCount(0);
  start();
  await expect(cardTitles(page, "No column").getByText("No column 28", { exact: true })).toBeInViewport(SLOW);
});

test("moves a card with the keyboard on the narrowest phones", async ({ page, signedInUser }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await openBoard(page, signedInUser.id, { "No column": 1, Doing: 1, Empty: 0, Last: 1 });
  await handle(page, "No column 1").focus();
  await page.keyboard.press("Space");
  await expect(announcement(page, "Picked up No column 1.")).toBeAttached();
  const steps = [
    ["ArrowRight", "Doing, position 1 of 2"],
    ["ArrowRight", "Empty, position 1 of 1"],
    ["ArrowRight", "Last, position 1 of 2"],
    ["ArrowLeft", "Empty, position 1 of 1"],
    ["ArrowLeft", "Doing, position 1 of 2"],
  ] as const;
  for (const [key, place] of steps) {
    await page.keyboard.press(key);
    await says(page, `No column 1 moved to ${place}.`);
  }
  await page.keyboard.press("ArrowLeft");
  await says(page, "No column 1 moved to position 1 of 1.");
  await page.keyboard.press("Escape");
});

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
    test.skip(HAS_COPY, NO_REQUEST);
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
      const found = () => [...seen].filter((title) => title.startsWith("B ")).length;
      for (let step = 0; step < 600 && found() < 120; step++) {
        const cards = [...track.querySelectorAll("[data-task]")];
        most = Math.max(most, cards.length);
        for (const card of cards) seen.add(card.querySelector(":scope > button")?.textContent ?? "");
        // Past the end of B, look again from the top: its next page may have come only now.
        track.scrollTop = track.scrollTop > 14_000 ? 0 : track.scrollTop + 500;
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      return { most, b: found() };
    });
    expect(result.most).toBeLessThanOrEqual(200);
    expect(result.b).toBe(120);
  });

  test("a card added to a long column shows at its end at once", async ({ page, signedInUser }) => {
    await openBoard(page, signedInUser.id, { "No column": 1, Long: 180 });
    // Tasks that load later go before the new one and move it down, so they wait until it was seen.
    let seen = () => {};
    const wasSeen = new Promise<void>((resolve) => (seen = resolve));
    await page.route(/\/api\/web\/lists\/.*\/tasks/, async (route) => {
      await wasSeen;
      await route.continue();
    });
    await columnOf(page, "Long").getByRole("button", { name: "+ Add task" }).click();
    const field = page.getByRole("textbox", { name: "Add a task to Long" });
    await field.fill("New");
    await field.press("Enter");
    await expect(cardTitles(page, "Long").getByText("New", { exact: true })).toBeInViewport(SLOW);
    seen();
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
