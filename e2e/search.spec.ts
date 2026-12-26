import type { Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { createDb } from "@/lib/db/client";
import { parseEnv } from "@/lib/env";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { lists } from "@/modules/lists/db/schema";
import { tasks } from "@/modules/tasks/db/schema";
import { expect as baseExpect, test } from "./fixtures/auth";
import {
  addTasks,
  detail,
  openInbox,
  SCREENS,
  seedInbox,
  titlesOf,
  waitForSaves,
  HAS_COPY,
  NO_REQUEST,
  catchUp,
} from "./fixtures/tasks";

// In CI, far from the database, each save takes over a second, and a search waits for the saves before it.
const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });

const field = (page: Page) => page.getByRole("searchbox", { name: "Search tasks and notes" });
const results = (page: Page) => page.getByRole("list", { name: "Search results" });
const rows = (page: Page) => results(page).getByRole("listitem");
const result = (page: Page, title: string) => results(page).getByRole("button", { name: title, exact: true });
const searchStatus = (page: Page, text: string) => page.getByRole("status").filter({ hasText: text });

/** On small screens this is the icon in the bar at the top, and on wide ones the link in the sidebar. */
async function openSearch(page: Page) {
  await page.getByRole("link", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Search" })).toBeVisible();
}

/** Writes a list "Work" and tasks in it and in the Inbox, oldest first. */
async function seedTasks(userId: string) {
  const db = createDb(parseEnv(process.env).DATABASE_URL);
  const [inbox] = await db
    .select({ id: lists.id })
    .from(lists)
    .where(and(eq(lists.userId, userId), eq(lists.isInbox, true)));
  if (!inbox) throw new Error("Open /app first: that creates the Inbox");
  const work = { id: uuidv7(), userId, name: "Work", position: "a5" };
  await db.insert(lists).values(work);
  const trip = uuidv7();
  const base = { userId, listId: inbox.id };
  await db.insert(tasks).values([
    { ...base, id: trip, title: "Trip", position: "a0" },
    { ...base, id: uuidv7(), parentId: trip, title: "Find a café", position: "a0" },
    { ...base, id: uuidv7(), title: "Cafeteria menu", position: "a1", completedAt: new Date() },
    { ...base, id: uuidv7(), listId: work.id, title: "Team lunch", notes: "At the CAFÉ", position: "a0" },
    { ...base, id: uuidv7(), listId: work.id, title: "Café invoice", position: "a1", priority: 3 as const },
    { ...base, id: uuidv7(), title: "Buy milk/eggs", position: "a2" },
  ]);
}

test.beforeEach(async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openInbox(page);
  await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
});

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("finds tasks of every list while typing, and changes them", async ({ page, signedInUser }) => {
      await seedTasks(signedInUser.id);
      await catchUp(page);
      await openSearch(page);
      await expect(page).toHaveTitle("Search — Daybook");
      await expect(field(page)).toBeFocused();
      await expect(page.getByText("Type a word or phrase to search across all your lists and notes.")).toBeVisible();

      await page.keyboard.type("caf");
      await expect(rows(page)).toHaveText([
        /^Café invoiceWork/,
        /^Cafeteria menuInbox/,
        /^Find a caféSubtask of Trip · Inbox/,
        /^Team lunchWork · Matched in notes/,
      ]);
      await expect(searchStatus(page, "Showing results for “caf”.")).toHaveCount(1);
      await expect(page).toHaveURL("/app/search?q=caf");
      await expect(field(page)).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(screen.use.viewport.width);

      // Completed and reopened tasks stay where they are.
      await results(page).getByRole("checkbox", { name: "Complete Café invoice" }).check();
      await expect(results(page).getByRole("checkbox", { name: "Reopen Café invoice" })).toBeFocused();
      await results(page).getByRole("checkbox", { name: "Reopen Cafeteria menu" }).uncheck();
      await expect(rows(page)).toHaveCount(4);

      await result(page, "Find a café").press("Enter");
      await expect(detail(page).getByRole("textbox", { name: "Task title" })).toHaveValue("Find a café");
      await expect(page).toHaveURL(/\/app\/search\?q=caf&task=/);
      await detail(page).getByRole("textbox", { name: "Task title" }).fill("Find a cafeteria");
      await page.keyboard.press("Enter");
      await page.keyboard.press("Escape");
      await expect(detail(page)).toHaveCount(0);
      await expect(result(page, "Find a cafeteria")).toBeFocused();
      await expect(page).toHaveURL("/app/search?q=caf");

      await page.getByRole("button", { name: "Actions for Cafeteria menu" }).click();
      await page.getByRole("menuitem", { name: "Move to list…" }).click();
      const move = page.getByRole("dialog", { name: "Move “Cafeteria menu”" });
      await move.getByRole("combobox", { name: "List" }).selectOption("Work");
      await move.getByRole("button", { name: "Move" }).click();
      await expect(rows(page).nth(1)).toHaveText(/^Cafeteria menuWork/);

      await page.getByRole("button", { name: "Actions for Café invoice" }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await expect(rows(page)).toHaveCount(3);
      await expect(result(page, "Cafeteria menu")).toBeFocused();
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await expect(rows(page).first()).toHaveText(/^Café invoiceWork/);

      await waitForSaves(page);
      await page.reload();
      await expect(field(page)).toHaveValue("caf");
      await expect(rows(page)).toHaveText([/^Café invoice/, /^Cafeteria menuWork/, /^Find a cafeteria/, /^Team lunch/]);
      await expect(results(page).getByRole("checkbox", { name: "Reopen Café invoice" })).toBeChecked();
    });
  });
}

test("Enter searches at once, and Back brings the search before it", async ({ page, signedInUser }) => {
  await seedTasks(signedInUser.id);
  await catchUp(page);
  await openSearch(page);
  await field(page).fill("invoice");
  await field(page).press("Enter");
  await expect(rows(page)).toHaveText([/^Café invoice/]);
  await field(page).fill("eggs");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(rows(page)).toHaveText([/^Buy milk\/eggs/]);

  await page.goBack();
  await expect(field(page)).toHaveValue("invoice");
  await expect(rows(page)).toHaveText([/^Café invoice/]);

  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("");
  await expect(results(page)).toHaveCount(0);
  await expect(page).toHaveURL("/app/search");
});

test("says when nothing is found, and refuses a text that is too long", async ({ page }) => {
  await openSearch(page);
  for (const text of ["nothing", "' & <-> :* (", "%"]) {
    await field(page).fill(text);
    await expect(searchStatus(page, `No tasks match “${text}”.`)).toBeVisible();
    await expect(page.getByText("Try fewer words or the start of a word.")).toBeVisible();
  }

  const long = "a".repeat(501);
  await field(page).fill(long);
  await expect(page.getByRole("alert").getByText("Search must be at most 500 characters.")).toBeVisible();
  await field(page).press("Enter");
  await expect(field(page)).toHaveValue(long);
  await expect(page).toHaveURL(/q=%25$/);
});

test("a search that failed says so, and can be tried again", async ({ page, signedInUser }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await seedTasks(signedInUser.id);
  await catchUp(page);
  await openSearch(page);
  const isSearch = (url: URL) => url.pathname === "/api/web/search";
  await page.route(isSearch, (route) => route.fulfill({ status: 500, body: "" }));
  await field(page).fill("trip");
  await expect(page.getByRole("alert").getByText("Could not search right now. Please try again.")).toBeVisible();

  await page.unroute(isSearch);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(rows(page)).toHaveText([/^Trip/]);
});

test("a late answer does not replace the results of a newer search", async ({ page, signedInUser }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await seedTasks(signedInUser.id);
  await catchUp(page);
  await openSearch(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const isSlow = (url: URL) => url.pathname === "/api/web/search" && url.searchParams.get("q") === "trip";
  await page.route(isSlow, async (route) => {
    await held;
    // The browser may have given up on it.
    await route.continue().catch(() => {});
  });
  const asked = page.waitForRequest((request) => isSlow(new URL(request.url())));
  await field(page).fill("trip");
  await asked;
  await field(page).fill("lunch");
  await expect(rows(page)).toHaveText([/^Team lunch/]);
  release();
  await page.waitForTimeout(500);
  await expect(rows(page)).toHaveText([/^Team lunch/]);
});

test("shows tags on the results, and puts one on a task", async ({ page, signedInUser }) => {
  await seedTasks(signedInUser.id);
  await catchUp(page);
  await openSearch(page);
  await field(page).fill("café");
  await result(page, "Find a café").click();
  await detail(page).getByRole("combobox", { name: "Add tag" }).fill("food");
  await page.keyboard.press("Enter");
  await expect(detail(page).getByRole("list", { name: "Tags of this task" }).getByRole("listitem")).toHaveCount(1);
  await expect(rows(page).filter({ hasText: "Find a café" })).toHaveText(/^Find a caféSubtask of Trip · Inbox.*#food/);
  await waitForSaves(page);
  await page.reload();
  await expect(rows(page).filter({ hasText: "#food" })).toHaveText([/^Find a café/]);
});

test("finds a task that was added just now", async ({ page }) => {
  await addTasks(page, "Fresh bread");
  await openSearch(page);
  await field(page).fill("bread");
  await expect(rows(page)).toHaveText([/^Fresh bread/]);
  await page.goBack();
  await expect(titlesOf(page)).toHaveText(["Fresh bread"]);
});

test("many results load in pages, with few rows in the page", async ({ page, signedInUser }) => {
  await seedInbox(signedInUser.id, { open: 230, completed: 0 });
  await catchUp(page);
  await openSearch(page);
  await field(page).fill("task");
  await expect(rows(page).first()).toHaveText(/^Task 230/);
  if (!HAS_COPY) await expect(rows(page).first()).toHaveAttribute("aria-setsize", "-1");
  await expect(async () => {
    await rows(page).last().scrollIntoViewIfNeeded();
    await expect(result(page, "Task 1")).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(rows(page).last()).toHaveAttribute("aria-setsize", "230");
  expect(await rows(page).count()).toBeLessThan(60);
});
