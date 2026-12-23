import { expect, type Locator, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { generateNKeysBetween } from "fractional-indexing";
import { createDb } from "@/lib/db/client";
import { parseEnv } from "@/lib/env";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { listColumns, lists } from "@/modules/lists/db/schema";
import { tasks } from "@/modules/tasks/db/schema";

/** In CI a save takes over a second, and a check often comes after several of them. */
export const SLOW = { timeout: 20_000 };

export const columnOf = (page: Page, name: string) => page.getByRole("region", { name, exact: true });
export const cardsOf = (page: Page, name: string) => columnOf(page, name).getByRole("listitem");
export const cardTitles = (page: Page, name: string) => cardsOf(page, name).locator("> button:first-of-type");
export const columnNames = (page: Page) => page.locator("[data-board] h2");
export const handle = (page: Page, title: string) => page.getByLabel(`Reorder ${title}`, { exact: true });
export const board = (page: Page) => page.locator("[data-board]");
export const viewButton = (page: Page, name: "List" | "Board") =>
  page.getByRole("group", { name: "View" }).getByRole("button", { name });

/** What a screen reader is told about a drag. Next.js may keep other pages in the document, with their own. */
export const announcement = (page: Page, message: string) =>
  page.locator("[aria-live=assertive]").filter({ hasText: message });

export const says = (page: Page, message: string) => expect(announcement(page, message)).toHaveText(message);

export async function centreOf(target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error("It is not on the page");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Makes the Inbox a board with these columns, "No column" first, and this many tasks in each: "Doing 1", "Doing 2" and
 * so on. The tasks of all columns alternate in the list.
 */
export async function seedBoard(userId: string, counts: Record<string, number>) {
  const db = createDb(parseEnv(process.env).DATABASE_URL);
  const [inbox] = await db
    .update(lists)
    .set({ view: "board" })
    .where(and(eq(lists.userId, userId), eq(lists.isInbox, true)))
    .returning({ id: lists.id });
  if (!inbox) throw new Error("Open /app first: that creates the Inbox");
  const names = Object.keys(counts);
  const own = names.filter((name) => name !== "No column");
  const keys = generateNKeysBetween(null, null, own.length);
  const columns = own.map((name, index) => ({ id: uuidv7(), userId, listId: inbox.id, name, position: keys[index] ?? "" }));
  if (columns.length > 0) await db.insert(listColumns).values(columns);

  const cards = names
    .flatMap((name) => Array.from({ length: counts[name] ?? 0 }, (_, index) => ({ name, number: index + 1 })))
    .sort((a, b) => a.number - b.number);
  const positions = generateNKeysBetween(null, null, cards.length);
  const rows = cards.map(({ name, number }, index) => ({
    id: uuidv7(),
    userId,
    listId: inbox.id,
    columnId: columns.find((column) => column.name === name)?.id ?? null,
    title: `${name} ${number}`,
    position: positions[index] ?? "",
  }));
  for (let from = 0; from < rows.length; from += 1000) await db.insert(tasks).values(rows.slice(from, from + 1000));
}

/** Shows the Inbox as such a board. The page must be on it already. */
export async function openBoard(page: Page, userId: string, counts: Record<string, number>) {
  await seedBoard(userId, counts);
  await page.reload();
  await expect(columnOf(page, "No column")).toBeVisible(SLOW);
  // The drag library adds this when it starts. Keys pressed before that do nothing.
  await expect(page.locator("[id^=rfd-announcement]")).toBeAttached(SLOW);
}
