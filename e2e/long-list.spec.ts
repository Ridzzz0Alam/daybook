import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/auth";
import { completedTasks, DESKTOP, openTasks, quickAdd, seedInbox, withoutCopy } from "./fixtures/tasks";

const OPEN = 5_000;
const COMPLETED = 300;
const taskRows = (page: Page) => page.locator("li[data-task]");

/** Scrolls a list to its end, a screen at a time, and gives every title in the order it was seen. */
const readToTheEnd = (page: Page, label: string) =>
  page.evaluate(async (name) => {
    const list = document.querySelector(`ul[aria-label="${name}"]`);
    const scroller = list?.parentElement;
    if (!list || !scroller) throw new Error(`No list ${name}`);
    const seen = new Set<string>();
    let mostRows = 0;
    let repeated = 0;
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
    for (let still = 0; still < 60; ) {
      const titles = [...list.querySelectorAll("li")].map((row) => row.querySelector(":scope > button")?.textContent ?? "");
      repeated += titles.length - new Set(titles).size;
      for (const title of titles) seen.add(title);
      mostRows = Math.max(mostRows, document.querySelectorAll("li[data-task]").length);
      const before = scroller.scrollTop;
      scroller.scrollTop += scroller.clientHeight;
      await frame();
      await frame();
      // At the end of the loaded rows, the next page needs a moment.
      still = scroller.scrollTop === before ? still + 1 : 0;
      if (still > 0) await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return { titles: [...seen], repeated, mostRows };
  }, label);

const numbered = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `Task ${from + i}`);

test.describe(DESKTOP.name, () => {
  test.use(DESKTOP.use);

  test("5,000 tasks: every one shows once, with at most 200 rows in the page", async ({ page, signedInUser }) => {
    test.setTimeout(120_000);
    await page.goto("/app");
    await expect(page.getByRole("main").getByText("No tasks yet.")).toBeVisible();
    await seedInbox(signedInUser.id, { open: OPEN, completed: COMPLETED });
    await page.reload();
    await expect(openTasks(page).getByRole("listitem").first()).toContainText("Task 1");

    // Changes made while pages are loading neither hide nor repeat other tasks.
    const reading = readToTheEnd(page, "Open tasks");
    await quickAdd(page).fill("New");
    await quickAdd(page).press("Enter");
    const { titles, repeated, mostRows } = await reading;
    expect(titles.filter((title) => title !== "New")).toEqual(numbered(1, OPEN));
    expect(repeated).toBe(0);
    expect(mostRows).toBeLessThanOrEqual(200);

    await page.getByRole("button", { name: `Completed (${COMPLETED})` }).click();
    await expect(completedTasks(page).getByRole("listitem").first()).toContainText(`Task ${OPEN + 1}`);
    const completed = await readToTheEnd(page, "Completed tasks");
    expect(completed.titles).toEqual(numbered(OPEN + 1, OPEN + COMPLETED));
    expect(completed.repeated).toBe(0);
    expect(completed.mostRows).toBeLessThanOrEqual(200);
    expect(await taskRows(page).count()).toBeLessThanOrEqual(200);
  });
});

test("a page that cannot be loaded can be tried again", async ({ page, signedInUser }) => {
  await withoutCopy(page);
  await page.goto("/app");
  await expect(page.getByRole("main").getByText("No tasks yet.")).toBeVisible();
  await seedInbox(signedInUser.id, { open: 150, completed: 0 });
  await page.route("**/api/web/lists/**", (route) => route.fulfill({ status: 500, body: "" }));
  await page.reload();
  await expect(openTasks(page).getByRole("listitem").first()).toContainText("Task 1");
  const scroller = openTasks(page).locator("..");
  await scroller.evaluate((element) => element.scrollTo(0, element.scrollHeight));
  await expect(page.getByRole("alert").filter({ hasText: "Could not load more tasks." })).toBeVisible();

  await page.unroute("**/api/web/lists/**");
  await page.getByRole("alert").filter({ hasText: "Could not load more tasks." }).getByRole("button", { name: "Try again" }).click();
  // The list gets longer when the page arrives, so its end is only then further down.
  await expect(async () => {
    await scroller.evaluate((element) => element.scrollTo(0, element.scrollHeight));
    await expect(openTasks(page).getByRole("button", { name: "Task 150", exact: true })).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 20_000 });
});
