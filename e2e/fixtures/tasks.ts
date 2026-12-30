import type { Page, Request } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import { createDb } from "@/lib/db/client";
import { parseEnv } from "@/lib/env";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { lists } from "@/modules/lists/db/schema";
import { tasks } from "@/modules/tasks/db/schema";
import { expect, test } from "./auth";

export const PHONE = { name: "360px, dark", use: { viewport: { width: 360, height: 740 }, colorScheme: "dark" } } as const;
export const DESKTOP = { name: "1280px, light", use: { viewport: { width: 1280, height: 800 }, colorScheme: "light" } } as const;
/** For layout, dragging and the main path of each feature. Other tests run at one size: each takes seconds in CI. */
export const SCREENS = [PHONE, DESKTOP];

export const openTasks = (page: Page) => page.getByRole("list", { name: "Open tasks" });
export const completedTasks = (page: Page) => page.getByRole("list", { name: "Completed tasks" });
export const quickAdd = (page: Page) => page.getByRole("textbox", { name: "Add a task", exact: true });
export const detail = (page: Page) => page.getByLabel("Task details", { exact: true });

/** The button with a task's title, which opens it. */
export const titleIn = (page: Page, title: string) =>
  openTasks(page).getByRole("button", { name: title, exact: true });

/** The titles in a list from top to bottom. */
export const titlesOf = (page: Page) => openTasks(page).locator("li > button:first-of-type");

export async function addTasks(page: Page, ...titles: string[]) {
  for (const title of titles) {
    await quickAdd(page).fill(title);
    await quickAdd(page).press("Enter");
    await expect(titleIn(page, title)).toBeVisible();
  }
}

const isAction = (url: URL) => url.pathname.startsWith("/app");

/**
 * Makes every change fail from now on: the device cannot store it, as with a full disk, and the server refuses what only it can do. With
 * `afterSaving`, the server does that, and only its answer is lost.
 */
export async function failSaves(page: Page, { afterSaving = false } = {}) {
  await untilCopy(page);
  await page.evaluate(() => {
    const { prototype } = IDBObjectStore;
    window.realAdd ??= prototype.add;
    prototype.add = () => {
      throw new DOMException("There is no space left", "QuotaExceededError");
    };
  });
  await page.route(isAction, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if (afterSaving) await route.fetch();
    await route.fulfill({ status: 500, body: "" });
  });
}

/** Lets changes through again. It waits for those that are failing just now. Other routes of the page go too. */
export async function allowSaves(page: Page) {
  await page.evaluate(() => {
    if (window.realAdd) IDBObjectStore.prototype.add = window.realAdd;
  });
  await page.unrouteAll({ behavior: "wait" });
}

declare global {
  interface Window {
    realAdd?: IDBObjectStore["add"];
    isStorageBlocked?: boolean;
  }
}

/** Waits until the screens show the copy on the device. */
export const untilCopy = (page: Page) =>
  expect.poll(() => page.evaluate(() => window.daybookDevice !== undefined), { timeout: 30_000 }).toBe(true);

/**
 * From now on this browser cannot keep a copy, as with blocked storage. The pages then read everything from the server. `allowStorage` ends that
 * for the page that is open.
 */
export async function withoutCopy(page: Page) {
  await page.addInitScript(() => {
    window.isStorageBlocked = true;
    const { open } = IDBFactory.prototype;
    IDBFactory.prototype.open = function (...input) {
      if (window.isStorageBlocked) throw new DOMException("Storage is blocked", "SecurityError");
      return open.apply(this, input);
    };
  });
  if (page.url() !== "about:blank") await page.reload();
}

export const allowStorage = (page: Page) => page.evaluate(() => void (window.isStorageBlocked = false));

const saves = new WeakMap<Page, { running: Set<Request>; lastEnd: number }>();

/** Opens the Inbox, and keeps track of the changes that are being saved from then on. */
export async function openInbox(page: Page, waitUntil: "load" | "commit" = "load") {
  const state = { running: new Set<Request>(), lastEnd: 0 };
  saves.set(page, state);
  const end = (request: Request) => {
    if (state.running.delete(request)) state.lastEnd = Date.now();
  };
  page.on("request", (request) => {
    if (request.method() === "POST" && isAction(new URL(request.url()))) state.running.add(request);
  });
  page.on("requestfinished", end);
  page.on("requestfailed", end);
  await page.goto("/app", { waitUntil });
}

/** Lets the page know what a test wrote to the database behind its back. */
export async function catchUp(page: Page) {
  await untilCopy(page);
  await page.evaluate(() => window.daybookDevice?.sync());
}

/** Holds the scripts of the page back, as on a slow connection. The answer lets them through. */
export async function holdScripts(page: Page): Promise<() => void> {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await released;
    await route.continue();
  });
  return release;
}

/** Waits until every change is saved. They go one at a time, so for a moment nothing more must start. The server has those from the device too. */
export async function waitForSaves(page: Page) {
  const state = saves.get(page);
  if (test.info().status === "skipped") return;
  if (!state) throw new Error("Call openInbox first");
  await expect.poll(() => state.running.size === 0 && Date.now() - state.lastEnd > 300, { timeout: 30_000 }).toBe(true);
  // Until there is a copy, changes wait only in the memory of the page.
  const isReady = () => page.evaluate(() => !location.pathname.startsWith("/app") || window.daybookDevice !== undefined || window.isStorageBlocked === true);
  if (!page.isClosed()) await expect.poll(isReady, { timeout: 30_000 }).toBe(true);
  // Reading the storage waits for a change that is still being written to it.
  const countWaiting = () =>
    page.evaluate(async () => {
      await window.daybookDevice?.refresh();
      return window.daybookDevice?.getView().waiting.length ?? 0;
    });
  if (!page.isClosed()) await expect.poll(countWaiting, { timeout: 30_000 }).toBe(0);
}

/** Writes many tasks into the Inbox at once: `Task 1` first, and the completed ones after the open ones. */
export async function seedInbox(userId: string, count: { open: number; completed: number }) {
  const db = createDb(parseEnv(process.env).DATABASE_URL);
  const [inbox] = await db
    .select({ id: lists.id })
    .from(lists)
    .where(and(eq(lists.userId, userId), eq(lists.isInbox, true)));
  if (!inbox) throw new Error("Open /app first: that creates the Inbox");
  const total = count.open + count.completed;
  const start = Date.UTC(2026, 0, 1);
  const rows = generateNKeysBetween(null, null, total).map((position, index) => ({
    id: uuidv7(),
    userId,
    listId: inbox.id,
    title: `Task ${index + 1}`,
    position,
    completedAt: index < count.open ? null : new Date(start - index * 1000),
  }));
  for (let from = 0; from < total; from += 1000) await db.insert(tasks).values(rows.slice(from, from + 1000));
}
