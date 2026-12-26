import type { Locator, Page } from "@playwright/test";
import { expect as baseExpect, test } from "./fixtures/auth";
import { block, minuteAt, openCalendar, section, seedCalendar, timed } from "./fixtures/calendar";
import { BROWSER, openInboxAt } from "./fixtures/dates";
import { addWeekly, says } from "./fixtures/repeats";
import { allowSaves, DESKTOP, detail, failSaves, PHONE, waitForSaves, HAS_COPY, NO_REQUEST } from "./fixtures/tasks";

// In CI, far from the database, each save takes over a second, and saves go one at a time.
const expect = baseExpect.configure({ timeout: 20_000 });
test.use(BROWSER);
test.describe.configure({ timeout: 120_000 });

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

// It is Thursday, 4 March 2027, 12:00 in Budapest.
const tasks = {
  inbox: {
    "Buy milk": { dueDate: "2027-03-04" },
    "Design review": timed("2027-03-04T14:00:00Z", "2027-03-04T13:00:00Z"),
    "Call clinic": timed("2027-03-04T16:00:00Z"),
  },
  work: {},
};

type Point = { x: number; y: number };
const day = (page: Page, date: string) => section(page, new RegExp(`${date}, `));
const title = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const copy = (page: Page) => page.locator("[data-drag-copy]");
const label = (page: Page) => page.locator("[data-drag-label]");
const notice = (page: Page, text: string | RegExp) => page.getByRole("status").filter({ hasText: text });
const question = (page: Page) => page.getByRole("dialog", { name: "Which dates should change?" });

async function pointIn(thing: Locator, down = 12): Promise<Point> {
  const box = await thing.boundingBox();
  if (!box) throw new Error("It is not on the page");
  return { x: box.x + Math.min(box.width / 2, 60), y: box.y + Math.min(down, box.height / 2) };
}

async function open(page: Page, userId: string, query: string) {
  await openInboxAt(page, userId);
  await seedCalendar(userId, tasks);
  await openCalendar(page, query);
}

test.describe("with a mouse", () => {
  test.use(DESKTOP.use);

  async function take(page: Page, thing: Locator, to: Point) {
    const from = await pointIn(thing);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
  }

  test("moves a task to another day and time, and back with Undo", async ({ page, signedInUser }) => {
    await open(page, signedInUser.id, "?view=week");
    const from = await pointIn(block(page, "Design review"));
    const friday = await pointIn(day(page, "5 March 2027"));
    await take(page, block(page, "Design review"), { x: friday.x, y: from.y + 30 });
    await expect(copy(page)).toContainText("14:30–15:30");
    await expect(block(page, "Design review")).toHaveCSS("opacity", "0.5");
    await page.mouse.up();
    await expect(copy(page)).toHaveCount(0);
    await expect(notice(page, /^Moved “Design review” to Fri,? 5 Mar, 14:30\./)).toHaveCount(1);
    await expect(day(page, "5 March 2027").getByRole("button", { name: "Design review", exact: true })).toBeFocused();
    await expect(detail(page)).toHaveCount(0);
    await waitForSaves(page);

    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(notice(page, /“Design review” is due Thu,? 4 Mar, 15:00 again\./)).toHaveCount(1);
    await expect(day(page, "4 March 2027").getByRole("button", { name: "Design review", exact: true })).toBeVisible();
    await waitForSaves(page);
    await page.reload();
    await expect(day(page, "4 March 2027").getByRole("button", { name: "Design review", exact: true })).toHaveAccessibleDescription(/14:00 to 15:00/);
  });

  test("changes nothing with Escape, outside, in the same place or by a click", async ({ page, signedInUser }) => {
    await open(page, signedInUser.id, "?view=day");
    const task = block(page, "Design review");
    const before = await minuteAt(page, task);
    const from = await pointIn(task);
    await take(page, task, { x: from.x, y: from.y + 60 });
    await expect(copy(page)).toContainText("15:00–16:00");
    await page.keyboard.press("Escape");
    await expect(copy(page)).toHaveCount(0);
    await page.mouse.up();
    await expect(page.getByText("Not moved.", { exact: true })).toHaveCount(1);

    await take(page, task, { x: from.x, y: 20 });
    await expect(label(page)).toContainText("Not moved");
    await page.mouse.up();
    // On the way out, the hours may have scrolled.
    const again = await pointIn(task);
    await take(page, task, { x: again.x + 40, y: again.y + 4 });
    await expect(copy(page)).toContainText("14:00–15:00");
    await page.mouse.up();
    expect(await minuteAt(page, task)).toBe(before);
    await expect(notice(page, /Moved/)).toHaveCount(0);
    await expect(detail(page)).toHaveCount(0);

    await title(page, "Design review").click();
    await expect(detail(page)).toBeVisible();
  });

  test("puts a task back that could not be saved", async ({ page, signedInUser }) => {
    test.skip(HAS_COPY, NO_REQUEST);
    await open(page, signedInUser.id, "?view=day");
    const task = block(page, "Design review");
    const before = await minuteAt(page, task);
    const from = await pointIn(task);
    await failSaves(page);
    await take(page, task, { x: from.x, y: from.y - 45 });
    await page.mouse.up();
    await expect(page.getByRole("alert").filter({ hasText: "Could not move “Design review”. Please try again." })).toBeVisible();
    await expect.poll(() => minuteAt(page, task)).toBe(before);
    await expect(title(page, "Design review")).toBeFocused();
    await expect(page.getByRole("button", { name: "Undo", exact: true })).toHaveCount(0);
    await allowSaves(page);
  });

  test("moves all-day tasks from day to day, but not into the hours", async ({ page, signedInUser }) => {
    await open(page, signedInUser.id, "?view=week");
    const milk = title(page, "Buy milk");
    const from = await pointIn(milk);
    const friday = await pointIn(day(page, "5 March 2027"));
    await take(page, milk, { x: friday.x, y: from.y + 250 });
    await expect(label(page)).toContainText("Not moved");
    await page.mouse.move(friday.x, from.y, { steps: 4 });
    await expect(label(page)).toContainText(/Fri,? 5 Mar$/);
    await page.mouse.up();
    await says(page, "Moved “Buy milk” to Fri");
    await expect(day(page, "5 March 2027").getByRole("button", { name: "Buy milk", exact: true })).toHaveAccessibleDescription(/^All day/);
  });

  test("moves a task to another day of the month, where it keeps its time", async ({ page, signedInUser }) => {
    await open(page, signedInUser.id, "?view=month");
    const target = page.getByRole("grid").getByRole("button", { name: /^\w+,? 16 March 2027\b/ });
    await take(page, title(page, "Design review"), await pointIn(target, 60));
    await expect(label(page)).toContainText(/Tue,? 16 Mar, 14:00–15:00/);
    await page.mouse.up();
    await says(page, "16 Mar, 14:00.");
    await expect(target).toHaveAccessibleName(/, 1 task$/);
    await waitForSaves(page);
    await page.reload();
    await expect(target).toHaveAccessibleName(/, 1 task$/);
  });

  test("moves all dates of a repeating task from the current one on", async ({ page, signedInUser }) => {
    await addWeekly(page, signedInUser.id);
    await openCalendar(page, "?view=month");
    const cell = (date: string) => page.locator("td", { has: page.getByRole("button", { name: new RegExp(`^\\w+,? ${date} March 2027\\b`) }) });
    const plants = (date: string) => cell(date).getByRole("button", { name: "Water plants", exact: true });
    await take(page, plants("4"), await pointIn(cell("5"), 60));
    await page.mouse.up();
    await question(page).getByRole("button", { name: "This and all later ones", exact: true }).click();
    await page.getByRole("dialog", { name: "New repeat" }).getByRole("button", { name: "Save", exact: true }).click();
    await says(page, "changed from Fri");
    await expect(plants("5")).toBeFocused();
    await expect(plants("12")).toBeVisible();
    await expect(plants("11")).toHaveCount(0);
  });

  test("asks which dates of a repeating task should move", async ({ page, signedInUser }) => {
    await addWeekly(page, signedInUser.id);
    await openCalendar(page, "?view=month");
    const cell = (date: string) => page.getByRole("button", { name: new RegExp(`^\\w+,? ${date} March 2027\\b`) });
    const later = page.locator("td", { has: cell("11") }).getByRole("button", { name: "Water plants", exact: true });
    await take(page, later, await pointIn(cell("12"), 60));
    await page.mouse.up();
    await expect(question(page).getByRole("heading")).toBeFocused();
    await expect(question(page).getByRole("button", { name: "Back", exact: true })).toHaveCount(0);
    // It waits in its new place.
    await expect(cell("12")).toHaveAccessibleName(/, 1 task$/);
    await question(page).getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(cell("12")).toHaveAccessibleName(/, no tasks$/);
    await expect(later).toBeFocused();

    await take(page, later, await pointIn(cell("12"), 60));
    await page.mouse.up();
    await question(page).getByRole("button", { name: "Only this one", exact: true }).click();
    await says(page, "12 Mar.");
    await expect(question(page)).toHaveCount(0);
    await expect(cell("11")).toHaveAccessibleName(/, no tasks$/);
    await expect(cell("12")).toHaveAccessibleName(/, 1 task$/);
    await expect(cell("18")).toHaveAccessibleName(/, 1 task$/);
  });
});

test.describe("with a finger", () => {
  test.use({ ...PHONE.use, hasTouch: true, isMobile: true });

  async function fingerOn(page: Page) {
    const client = await page.context().newCDPSession(page);
    const send = (type: "touchStart" | "touchMove" | "touchEnd", point?: Point) =>
      client.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [{ ...point, id: 0 }] : [] });
    return {
      down: (at: Point) => send("touchStart", at),
      up: () => send("touchEnd"),
      /** The first one is at `at` and stays. */
      second: (at: Point) =>
        client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 0 }, { x: at.x + 60, y: at.y + 80, id: 1 }] }),
      async move(from: Point, to: Point) {
        for (let step = 1; step <= 8; step++) {
          await send("touchMove", { x: from.x + ((to.x - from.x) * step) / 8, y: from.y + ((to.y - from.y) * step) / 8 });
        }
      },
    };
  }
  const scrolled = (page: Page) => page.locator("[data-hours-scroller]").evaluate((element) => element.scrollTop);

  test("scrolls at once, and drags after holding, to a time or to a day of the week", async ({ page, signedInUser }) => {
    await open(page, signedInUser.id, "?view=week");
    const finger = await fingerOn(page);
    const task = block(page, "Design review");
    const top = await scrolled(page);
    let from = await pointIn(task);
    await finger.down(from);
    await finger.move(from, { x: from.x, y: from.y - 60 });
    await expect(copy(page)).toHaveCount(0);
    await finger.up();
    await expect.poll(() => scrolled(page)).toBeGreaterThan(top + 20);
    await expect(notice(page, /Moved/)).toHaveCount(0);

    await task.scrollIntoViewIfNeeded();
    from = await pointIn(task);
    await finger.down(from);
    await expect(copy(page)).toContainText("14:00–15:00");
    // As far as the first events that a browser holds back.
    await finger.move(from, { x: from.x, y: from.y + 15 });
    await expect(copy(page)).toContainText("14:15–15:15");
    // A second finger puts it back.
    await finger.second({ x: from.x, y: from.y + 15 });
    await expect(copy(page)).toHaveCount(0);
    await finger.up();
    await expect(page.getByText("Not moved.", { exact: true })).toHaveCount(1);
    await finger.down(from);
    await expect(copy(page)).toBeVisible();
    await finger.move(from, { x: from.x, y: from.y + 15 });
    await finger.up();
    await expect(notice(page, /^Moved “Design review” to Thu,? 4 Mar, 14:15\./)).toHaveCount(1);
    await expect(detail(page)).toHaveCount(0);

    from = await pointIn(task);
    const saturday = page.getByRole("group", { name: "Days of the week" }).getByRole("button", { name: /6 March 2027, / });
    await finger.down(from);
    await expect(copy(page)).toBeVisible();
    await finger.move(from, await pointIn(saturday, 20));
    await expect(label(page)).toContainText(/Sat,? 6 Mar, 14:15–15:15/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(PHONE.use.viewport.width);
    await finger.up();
    await expect(saturday).toHaveAccessibleName(/, 1 task$/);
    await expect(saturday).toBeFocused();
    await waitForSaves(page);
    await saturday.click();
    await expect(task).toBeVisible();
  });

  test("scrolls the hours at their edge", async ({ page, signedInUser }) => {
    await open(page, signedInUser.id, "?view=day");
    const finger = await fingerOn(page);
    const from = await pointIn(block(page, "Design review"));
    const top = await scrolled(page);
    await finger.down(from);
    await expect(copy(page)).toBeVisible();
    await finger.move(from, { x: from.x, y: PHONE.use.viewport.height - 6 });
    await expect.poll(() => scrolled(page)).toBeGreaterThan(top + 150);
    await finger.up();
    await says(page, "Moved “Design review” to Thu");
  });
});
