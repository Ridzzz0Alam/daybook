import type { Locator, Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { createDb } from "@/lib/db/client";
import { parseEnv } from "@/lib/env";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { lists } from "@/modules/lists/db/schema";
import { tasks } from "@/modules/tasks/db/schema";
import { expect } from "./auth";

type Row = Partial<typeof tasks.$inferInsert>;

/** For a due time, which needs a zone too. */
export const timed = (dueAt: string, startAt?: string): Row => ({
  dueAt: new Date(dueAt),
  startAt: startAt ? new Date(startAt) : null,
  timeZone: "Europe/Budapest",
});

/** Writes tasks into the Inbox and a new list "Work", by title. The Inbox must be there, so open it first. */
export async function seedCalendar(userId: string, { inbox = {}, work = {} }: Record<"inbox" | "work", Record<string, Row>>) {
  const db = createDb(parseEnv(process.env).DATABASE_URL);
  const [own] = await db
    .select({ id: lists.id })
    .from(lists)
    .where(and(eq(lists.userId, userId), eq(lists.isInbox, true)));
  if (!own) throw new Error("Open /app first: that creates the Inbox");
  const workId = uuidv7();
  await db.insert(lists).values({ id: workId, userId, name: "Work", position: "a5" });
  const rowsOf = (listId: string, byTitle: Record<string, Row>) =>
    Object.entries(byTitle).map(([title, row], index) => ({
      id: uuidv7(),
      userId,
      listId,
      title,
      position: `a${index}`,
      ...row,
    }));
  await db.insert(tasks).values([...rowsOf(own.id, inbox), ...rowsOf(workId, work)]);
}

export const rangeHeading = (page: Page) => page.getByRole("heading", { level: 1 });
export const navigation = (page: Page, name: "Today" | `${"Previous" | "Next"} ${"period" | "month" | "week" | "three days" | "day" | "four weeks"}`) =>
  page.getByRole("group", { name: "Date navigation" }).getByRole("button", { name, exact: true });
type ViewName = "Agenda" | "Month" | "Week" | "Three days" | "Day" | "Timeline";
export const viewButton = (page: Page, name: ViewName) =>
  page.getByRole("group", { name: "Calendar view" }).getByRole("button", { name, exact: true });
/** What there is instead of the buttons where they do not fit: on small screens, and beside an open task. */
export const viewSelect = (page: Page) => page.getByRole("combobox", { name: "Calendar view" });
const hasViewButtons = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
export const chooseView = async (page: Page, name: ViewName) => {
  if (hasViewButtons(page)) await viewButton(page, name).click();
  else await viewSelect(page).selectOption(name);
};
export const expectView = (page: Page, name: ViewName) =>
  hasViewButtons(page)
    ? expect(viewButton(page, name)).toHaveAttribute("aria-pressed", "true")
    : expect(viewSelect(page).getByRole("option", { selected: true })).toHaveText(name);
/** The button in the bar above every view. */
export const addButton = (page: Page) => page.getByRole("button", { name: "Add task", exact: true });
export const addDialog = (page: Page) => page.getByRole("dialog", { name: "Add task", exact: true });

/** A day in the month, such as "4 March 2027". */
export const dayInMonth = (page: Page, date: string) =>
  page.getByRole("grid").getByRole("button", { name: new RegExp(`^\\w+,? ${date}\\b`) });
/** The task in the hours of a day, with its title. */
export const block = (page: Page, title: string) =>
  page.getByRole("list", { name: "Tasks with a time" }).getByRole("listitem").filter({ hasText: title });
/** Where something is in the hours, in minutes from the first moment of the day. */
export async function minuteAt(page: Page, thing: Locator): Promise<number> {
  const [box, hours] = await Promise.all([thing.boundingBox(), page.getByRole("group", { name: "Add at a time" }).getByRole("button").first().boundingBox()]);
  if (!box || !hours) throw new Error("It is not on the page");
  return Math.round(box.y - hours.y);
}

/** One part of the agenda by its heading, such as /^Today/ or "Overdue (2)". */
export const section = (page: Page, name: string | RegExp) => page.getByRole("region", { name });
export const sections = (page: Page) => page.locator("main section h2");
export const titlesIn = (page: Page, name: string | RegExp) => section(page, name).locator("li > button:first-of-type > span:first-child");

export async function openCalendar(page: Page, query = "") {
  await page.goto(`/app/calendar${query}`);
  await expect(navigation(page, "Today")).toBeVisible();
  await expect(page.getByText("Loading calendar…")).toHaveCount(0, { timeout: 20_000 });
}
