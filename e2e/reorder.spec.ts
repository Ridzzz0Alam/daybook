import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures/auth";
import { addTasks, allowSaves, completedTasks, DESKTOP, detail, failSaves, openInbox, openTasks, PHONE, SCREENS, seedInbox, titleIn, titlesOf, waitForSaves, HAS_COPY, NO_REQUEST } from "./fixtures/tasks";

const handle = (page: Page, title: string) => page.getByLabel(`Reorder ${title}`, { exact: true });
const subtaskTitles = (page: Page) =>
  detail(page).getByRole("list", { name: "Subtasks" }).locator("li > button:first-of-type");
/** What a screen reader is told about a drag. Next.js may keep other pages in the document, with their own. */
const announced = (page: Page, message: string) =>
  expect(page.locator("[aria-live=assertive]").filter({ hasText: message })).toHaveText(message);

async function centreOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error("It is not on the page");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Picks up a task by its handle and holds it over the row of another one. */
async function holdOver(page: Page, title: string, over: Locator) {
  const [from, to] = [await centreOf(handle(page, title)), await centreOf(over)];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, to.y, { steps: 15 });
}

async function chooseAction(page: Page, title: string, action: string) {
  await page.getByRole("button", { name: `Actions for ${title}` }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

test.beforeEach(async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openInbox(page);
  await expect(page.getByRole("main").getByText("Type a title above and press Enter to add your first task.")).toBeVisible();
});

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("drags a task by mouse, and keeps the order after a reload", async ({ page }) => {
      await addTasks(page, "D", "C", "B", "A");
      await holdOver(page, "A", titleIn(page, "C"));
      await announced(page, "A moved to position 3 of 4.");
      await expect(page.locator("[data-drop-line]")).toBeVisible();
      await expect(page.locator("[data-lifted]").getByLabel("Reorder A")).toHaveCSS("opacity", "1");
      await page.mouse.up();
      await announced(page, "Dropped A at position 3 of 4.");
      await expect(titlesOf(page)).toHaveText(["B", "C", "A", "D"]);
      await expect(page.locator("[data-drop-line]")).toHaveCount(0);

      await waitForSaves(page);
      await page.reload();
      await expect(titlesOf(page)).toHaveText(["B", "C", "A", "D"]);
    });
  });
}

test.describe(PHONE.name, () => {
  test.use(PHONE.use);

  test("moves a task up and down from its menu", async ({ page }) => {
    await addTasks(page, "C", "B", "A");
    await chooseAction(page, "A", "Move down");
    await expect(titlesOf(page)).toHaveText(["B", "A", "C"]);
    await expect(page.getByRole("status").filter({ hasText: "A moved to position 2 of 3." })).toBeAttached();
    await expect(page.getByRole("button", { name: "Actions for A" })).toBeFocused();
    await chooseAction(page, "C", "Move up");
    await expect(titlesOf(page)).toHaveText(["B", "C", "A"]);

    await page.getByRole("button", { name: "Actions for A" }).click();
    await expect(page.getByRole("menuitem", { name: "Move down" })).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");
    await waitForSaves(page);
    await page.reload();
    await expect(titlesOf(page)).toHaveText(["B", "C", "A"]);
  });

  test("orders subtasks by mouse, keyboard and menu", async ({ page }) => {
    await addTasks(page, "Trip");
    await titleIn(page, "Trip").click();
    const add = detail(page).getByRole("textbox", { name: "Add a subtask" });
    for (const title of ["One", "Two", "Three"]) {
      await add.fill(title);
      await add.press("Enter");
    }
    await expect(subtaskTitles(page)).toHaveText(["One", "Two", "Three"]);

    await holdOver(page, "One", subtaskTitles(page).nth(2));
    await announced(page, "One moved to position 3 of 3.");
    await page.mouse.up();
    await expect(subtaskTitles(page)).toHaveText(["Two", "Three", "One"]);
    await announced(page, "Dropped One at position 3 of 3.");

    await handle(page, "One").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await announced(page, "One moved to position 2 of 3.");
    // Cancels the move only. The task stays open.
    await page.keyboard.press("Escape");
    await announced(page, "Move cancelled. One returned to position 3.");
    await expect(subtaskTitles(page)).toHaveText(["Two", "Three", "One"]);

    await chooseAction(page, "Three", "Move up");
    await expect(subtaskTitles(page)).toHaveText(["Three", "Two", "One"]);
    await waitForSaves(page);
    await page.reload();
    await expect(subtaskTitles(page)).toHaveText(["Three", "Two", "One"]);
  });
});

test.describe(DESKTOP.name, () => {
  test.use(DESKTOP.use);

  test("moves a task with the keyboard only, and says each step", async ({ page }) => {
    await addTasks(page, "C", "B", "A");
    await page.getByRole("checkbox", { name: "Complete A" }).focus();
    await page.keyboard.press("Shift+Tab");
    await expect(handle(page, "A")).toBeFocused();
    await expect(handle(page, "A")).toHaveAccessibleDescription(/^Press Space to pick up\./);

    await page.keyboard.press("Space");
    await announced(
      page,
      "Picked up A. Position 1 of 3. Use arrow keys to move, Space to drop, Escape to cancel.",
    );
    await page.keyboard.press("ArrowDown");
    await announced(page, "A moved to position 2 of 3.");
    await page.keyboard.press("Escape");
    await announced(page, "Move cancelled. A returned to position 1.");
    await expect(titlesOf(page)).toHaveText(["A", "B", "C"]);
    await expect(handle(page, "A")).toBeFocused();

    for (const [drop, order] of [["Enter", ["B", "A", "C"]], ["Space", ["B", "C", "A"]]] as const) {
      await page.keyboard.press("Space");
      await announced(page, `Picked up A. Position ${order.indexOf("A")} of 3. Use arrow keys to move, Space to drop, Escape to cancel.`);
      await page.keyboard.press("ArrowDown");
      await announced(page, `A moved to position ${order.indexOf("A") + 1} of 3.`);
      await page.keyboard.press(drop);
      await expect(titlesOf(page)).toHaveText([...order]);
      await expect(handle(page, "A")).toBeFocused();
    }
    await waitForSaves(page);
    await page.reload();
    await expect(titlesOf(page)).toHaveText(["B", "C", "A"]);
  });
});

test.describe("on a touch screen", () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });

  test("drags a task by its handle, which is always visible", async ({ page }) => {
    await addTasks(page, "C", "B", "A");
    await expect(handle(page, "A")).toHaveCSS("opacity", "1");
    const [from, to] = [await centreOf(handle(page, "A")), await centreOf(titleIn(page, "C"))];
    const client = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", y?: number) =>
      client.send("Input.dispatchTouchEvent", { type, touchPoints: y === undefined ? [] : [{ x: from.x, y }] });

    await touch("touchStart", from.y);
    await announced(page, "Picked up A. Position 1 of 3. Use arrow keys to move, Space to drop, Escape to cancel.");
    for (let step = 1; step <= 10; step++) await touch("touchMove", from.y + ((to.y - from.y) * step) / 10);
    await announced(page, "A moved to position 3 of 3.");
    await touch("touchEnd");
    await expect(titlesOf(page)).toHaveText(["B", "C", "A"]);
  });
});

test("a move that could not be saved goes back to its place, with a message", async ({ page }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await addTasks(page, "C", "B", "A");
  await waitForSaves(page);
  await failSaves(page);
  await holdOver(page, "A", titleIn(page, "C"));
  await announced(page, "A moved to position 3 of 3.");
  await page.mouse.up();
  const alert = page.getByRole("alert").filter({ hasText: "Could not move A. Returned to its previous position." });
  await expect(alert).toBeVisible();
  await expect(titlesOf(page)).toHaveText(["A", "B", "C"]);

  await allowSaves(page);
  await alert.getByRole("button", { name: "Dismiss" }).click();
  await chooseAction(page, "A", "Move down");
  await waitForSaves(page);
  await page.reload();
  await expect(titlesOf(page)).toHaveText(["B", "A", "C"]);
});

test("several quick moves are all kept, in order", async ({ page }) => {
  await addTasks(page, "D", "C", "B", "A");
  for (let move = 0; move < 3; move++) await chooseAction(page, "A", "Move down");
  await chooseAction(page, "D", "Move up");
  await expect(titlesOf(page)).toHaveText(["B", "D", "C", "A"]);
  await waitForSaves(page);
  await page.reload();
  await expect(titlesOf(page)).toHaveText(["B", "D", "C", "A"]);
});

test("completed tasks have no handle, and only the menu items that fit them", async ({ page }) => {
  await addTasks(page, "Done");
  await page.getByRole("checkbox", { name: "Complete Done" }).click();
  await page.getByRole("button", { name: "Completed (1)" }).click();
  await expect(completedTasks(page).getByRole("listitem")).toHaveCount(1);
  await expect(handle(page, "Done")).toHaveCount(0);
  await page.getByRole("button", { name: "Actions for Done" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Change date…", "Move to list…", "Delete"]);
});

test("a task moved after the last loaded one stays there, and the rest of the list still loads", async ({
  page,
  signedInUser,
}) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await seedInbox(signedInUser.id, { open: 150, completed: 0 });
  // Without the next page, the last loaded task is the end of what can be seen.
  const pages = "**/api/web/lists/**";
  await page.route(pages, (route) => route.fulfill({ status: 500, body: "" }));
  await page.reload();
  await expect(titleIn(page, "Task 1")).toBeVisible();
  const scroller = openTasks(page).locator("..");
  await scroller.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await expect(page.getByRole("alert").filter({ hasText: "Could not load more tasks." })).toBeVisible();

  await chooseAction(page, "Task 99", "Move down");
  await expect(titlesOf(page).last()).toHaveText("Task 99");
  await waitForSaves(page);
  await expect(titlesOf(page).last()).toHaveText("Task 99");

  await page.unroute(pages);
  await page.getByRole("button", { name: "Try again" }).click();
  await scroller.evaluate((element) => element.scrollBy(0, 48 * 5));
  await expect
    .poll(async () => {
      const titles = await titlesOf(page).allTextContents();
      const index = titles.indexOf("Task 100");
      return titles.slice(index - 1, index + 4);
    })
    .toEqual(["Task 98", "Task 100", "Task 99", "Task 101", "Task 102"]);
});
