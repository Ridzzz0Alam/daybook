import type { Page } from "@playwright/test";
import { createDb } from "@/lib/db/client";
import { parseEnv } from "@/lib/env";
import { userSettings } from "@/modules/settings/db/schema";
import { expect } from "./auth";
import { detail, openInbox, titleIn } from "./tasks";

/** Thursday, 4 March 2027, 12:00 in Budapest. */
export const NOON = new Date("2027-03-04T11:00:00Z");

/** For `test.use`. The browser is in another zone than the user, so that a test fails if a date follows the browser. */
export const BROWSER = { locale: "en-GB", timezoneId: "America/Los_Angeles" } as const;

/** Opens the Inbox of a user who lives in Budapest, with the browser's clock at `now`. It goes on from there. */
export async function openInboxAt(page: Page, userId: string, now = NOON, waitUntil?: "load" | "commit") {
  await createDb(parseEnv(process.env).DATABASE_URL)
    .insert(userSettings)
    .values({ userId, timeZone: "Europe/Budapest", weekStart: 1 });
  await page.clock.install({ time: now });
  await openInbox(page, waitUntil);
}

export const picker = (page: Page) => page.getByRole("dialog", { name: "Choose date" });
export const pickerField = (page: Page, name: "Due date" | "Time" | "Start date" | "Start time") =>
  picker(page).getByRole("textbox", { name, exact: true });
export const pickerButton = (page: Page, name: string) => picker(page).getByRole("button", { name, exact: true });
/** A day in the grid, such as "5 March 2027". */
export const day = (page: Page, date: string) => picker(page).getByRole("button", { name: new RegExp(`\\b${date}$`) });

/** "Due" in the task detail. Its name says the date. */
export const dueButton = (page: Page) => detail(page).getByRole("button", { name: /^Due, / });

export async function chooseChangeDate(page: Page, title: string) {
  await page.getByRole("button", { name: `Actions for ${title}`, exact: true }).click();
  await page.getByRole("menuitem", { name: "Change date…", exact: true }).click();
  await expect(picker(page)).toBeVisible();
}

/** Saving takes a trip to the database, and the dialog waits for it. */
export async function savePicker(page: Page) {
  await pickerButton(page, "Save").click();
  await expect(picker(page)).toHaveCount(0, { timeout: 20_000 });
}

/** What a screen reader hears after the title of an open task: "Due: Today". */
export const expectDue = (page: Page, title: string, due: string) =>
  expect(titleIn(page, title)).toHaveAccessibleDescription(due && `Due: ${due}`, { timeout: 20_000 });
