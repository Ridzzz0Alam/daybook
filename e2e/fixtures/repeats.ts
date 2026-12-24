import type { Page } from "@playwright/test";
import { expect } from "./auth";
import { chooseChangeDate, pickerField, savePicker } from "./dates";
import { detail } from "./tasks";

export const repeatDialog = (page: Page) => page.getByRole("dialog", { name: "Repeat", exact: true });
export const repeatButton = (page: Page, name: string) => repeatDialog(page).getByRole("button", { name, exact: true });
export const repeatSelect = (page: Page, name: "Repeats" | "Unit" | "Ends") =>
  repeatDialog(page).getByRole("combobox", { name, exact: true });
/** "Repeat" in the task detail. Its name says the rule. */
export const repeatField = (page: Page) => detail(page).getByRole("button", { name: /^Repeat, / });

export async function chooseAction(page: Page, title: string, action: string) {
  await page.getByRole("button", { name: `Actions for ${title}`, exact: true }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

export async function setDueDate(page: Page, title: string, date: string) {
  await chooseChangeDate(page, title);
  await pickerField(page, "Due date").fill(date);
  await savePicker(page);
}

export async function saveRepeat(page: Page) {
  await repeatButton(page, "Save").click();
  await expect(repeatDialog(page)).toHaveCount(0, { timeout: 20_000 });
}

/** The message with "Undo", which is also what a screen reader hears. */
export const says = (page: Page, text: string) =>
  expect(page.getByRole("status").filter({ hasText: text })).toHaveCount(1, { timeout: 20_000 });
