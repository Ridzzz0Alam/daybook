import type { Page } from "@playwright/test";
import { expect as baseExpect, test } from "./fixtures/auth";
import { openCalendar, section, titlesIn } from "./fixtures/calendar";
import { BROWSER, chooseChangeDate, dueButton, expectDue, openInboxAt, picker, pickerButton, pickerField } from "./fixtures/dates";
import { chooseAction, repeatField, saveRepeat, says, setDueDate } from "./fixtures/repeats";
import { addTasks, allowSaves, DESKTOP, detail, failSaves, PHONE, quickAdd, SCREENS, titleIn, titlesOf, waitForSaves } from "./fixtures/tasks";

// In CI, far from the database, each save takes over a second, and saves go one at a time.
const expect = baseExpect.configure({ timeout: 20_000 });
test.use(BROWSER);
test.describe.configure({ timeout: 120_000 });

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

const question = (page: Page) => page.getByRole("dialog", { name: "Which dates should change?" });
const newRepeat = (page: Page) => page.getByRole("dialog", { name: "New repeat" });
const deleting = (page: Page) => page.getByRole("dialog", { name: "Delete “Water plants”?" });
const fits = (dialog: ReturnType<typeof question>) =>
  dialog.evaluate((element) => element.scrollWidth - element.clientWidth);

/** Every Thursday from today on: it is Thursday, 4 March 2027, 12:00 in Budapest. */
async function addWeekly(page: Page, userId: string) {
  await openInboxAt(page, userId);
  await addTasks(page, "Water plants");
  await setDueDate(page, "Water plants", "2027-03-04");
  await chooseAction(page, "Water plants", "Repeat…");
  await saveRepeat(page);
  await waitForSaves(page);
}

/** Opens a later date in the calendar, and its date picker. */
async function changeLater(page: Page, day: RegExp, date: string) {
  await openCalendar(page);
  await section(page, day).getByRole("button", { name: "Water plants", exact: true }).click();
  await dueButton(page).click();
  await pickerField(page, "Due date").fill(date);
  await pickerButton(page, "Save").click();
}

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("a repeat typed with a new task is saved, and can be kept as text", async ({ page, signedInUser }) => {
      const { width } = screen.use.viewport;
      const typed = "Water plants every mon and thu";
      await openInboxAt(page, signedInUser.id);
      await quickAdd(page).fill(typed);
      await expect(page.getByText(/^“every mon and thu” → Every week on Monday and Thursday, from Thu,? 4 March 2027$/)).toBeVisible();
      await expect(page.getByRole("status").filter({ hasText: "Repeat detected: every week on Monday and Thursday, from" })).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await quickAdd(page).press("Enter");
      await expectDue(page, "Water plants", "Today Repeating");
      await says(page, "every week on Monday and Thursday.");
      await page.getByRole("button", { name: "Keep as text", exact: true }).click();
      await expect(titlesOf(page)).toHaveText([typed]);
      await expectDue(page, typed, "");
      await waitForSaves(page);
      await page.reload();
      await expect(titlesOf(page)).toHaveText([typed]);
      await expectDue(page, typed, "");
    });

    test("all later dates move to another weekday", async ({ page, signedInUser }) => {
      await addWeekly(page, signedInUser.id);
      await chooseChangeDate(page, "Water plants");
      await pickerField(page, "Due date").fill("2027-03-05");
      await pickerButton(page, "Save").click();
      await expect(question(page).getByRole("heading")).toBeFocused();
      await expect(question(page)).toContainText("Completed ones stay.");
      expect(await fits(question(page))).toBe(0);

      // "Back" goes to what was typed.
      await question(page).getByRole("button", { name: "Back", exact: true }).click();
      await expect(pickerField(page, "Due date")).toHaveValue("2027-03-05");
      await pickerButton(page, "Save").click();
      await question(page).getByRole("button", { name: "This and all later ones", exact: true }).click();
      await expect(newRepeat(page)).toContainText("Friday is not in the repeat, so the repeat changes too.");
      await expect(newRepeat(page)).toContainText("Next dates: Fri 5 Mar, Fri 12 Mar, Fri 19 Mar");
      await expect(newRepeat(page).getByRole("group", { name: "On" })).toHaveCount(0);
      expect(await fits(newRepeat(page))).toBe(0);
      await newRepeat(page).getByRole("button", { name: "Save", exact: true }).click();
      await says(page, "“Water plants” changed from Fri 5 Mar on.");
      await expect(newRepeat(page)).toHaveCount(0);
      await expectDue(page, "Water plants", "Tomorrow Repeating");
      await titleIn(page, "Water plants").click();
      await expect(repeatField(page)).toHaveAccessibleName("Repeat, every week on Friday");
    });
  });
}

test.describe(DESKTOP.name, () => {
  test.use(DESKTOP.use);

  test("only one date moves, and a failure says so in the question", async ({ page, signedInUser }) => {
    await addWeekly(page, signedInUser.id);
    await chooseChangeDate(page, "Water plants");
    await pickerField(page, "Due date").fill("2027-03-12");
    await pickerButton(page, "Save").click();
    await expect(question(page)).toContainText("Completed ones stay.");
    const one = question(page).getByRole("button", { name: "Only this one", exact: true });
    await failSaves(page);
    await one.click();
    await expect(question(page).getByRole("alert")).toHaveText("Could not save date. Please try again.");
    await allowSaves(page);
    await one.click();
    // The next date comes before the one that moved.
    await says(page, "Only Thu 4 Mar moved, to Fri 12 Mar. Next: Thu 11 Mar.");
    await expect(question(page)).toHaveCount(0);
    await expectDue(page, "Water plants", "11 Mar Repeating");
    await waitForSaves(page);

    await openCalendar(page);
    for (const day of [/11 March/, /12 March/, /18 March/]) await expect(titlesIn(page, day)).toHaveText(["Water plants"]);
    await changeLater(page, /18 March/, "2027-03-17");
    await question(page).getByRole("button", { name: "Only this one", exact: true }).click();
    await says(page, "Only Thu 18 Mar moved, to Wed 17 Mar.");
    await waitForSaves(page);
    // From the 11th on, that move would be lost. The 12th was before it by the rule, so it stays.
    await changeLater(page, /11 March/, "2027-03-10");
    await expect(question(page)).toContainText("1 date that you moved goes back to the rule.");
  });

  test("a later date and those after it become a task of their own", async ({ page, signedInUser }) => {
    await addWeekly(page, signedInUser.id);
    await changeLater(page, /18 March/, "2027-03-19");
    await question(page).getByRole("button", { name: "This and all later ones", exact: true }).click();
    await newRepeat(page).getByRole("button", { name: "Save", exact: true }).click();
    await says(page, "“Water plants” now has two tasks: one until Thu 11 Mar, and one from Fri 19 Mar on.");
    await expect(repeatField(page)).toHaveAccessibleName("Repeat, every week on Friday");
    for (const day of [/4 March/, /11 March/, /19 March/, /26 March/]) await expect(titlesIn(page, day)).toHaveText(["Water plants"]);
    await expect(section(page, /18 March/)).toHaveCount(0);
  });

  test("the user chooses the weekdays, and the time changes without that", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await quickAdd(page).fill("Water plants every mon and thu");
    await quickAdd(page).press("Enter");
    await expectDue(page, "Water plants", "Today Repeating");
    await chooseChangeDate(page, "Water plants");
    await pickerField(page, "Due date").fill("every friday");
    await expect(pickerField(page, "Due date")).toHaveAccessibleDescription("To change the repeat, use “Repeat”.");
    await pickerButton(page, "Save").click();
    await expect(picker(page).getByRole("alert")).toHaveText("To change the repeat, use “Repeat”.");

    await pickerField(page, "Due date").fill("tomorrow");
    await pickerButton(page, "Save").click();
    await question(page).getByRole("button", { name: "This and all later ones", exact: true }).click();
    const dayButton = (name: string) => newRepeat(page).getByRole("button", { name, exact: true });
    // A week of days fits beside each other on a phone too.
    await page.setViewportSize(PHONE.use.viewport);
    const [monday, sunday] = await Promise.all(["Monday", "Sunday"].map((name) => dayButton(name).boundingBox()));
    expect(sunday?.y).toBe(monday?.y);
    await page.setViewportSize(DESKTOP.use.viewport);
    await expect(dayButton("Friday")).toHaveAttribute("aria-pressed", "true");
    await expect(dayButton("Thursday")).toHaveAttribute("aria-pressed", "false");
    await dayButton("Friday").press("Space");
    await expect(dayButton("Friday")).toHaveAttribute("aria-pressed", "true");
    await dayButton("Wednesday").press("Space");
    await expect(newRepeat(page)).toContainText("Every week on Monday, Wednesday and Friday");
    await dayButton("Save").click();
    await says(page, "“Water plants” changed from Fri 5 Mar on.");
    await expectDue(page, "Water plants", "Tomorrow Repeating");

    await chooseChangeDate(page, "Water plants");
    await pickerButton(page, "+ Add time").click();
    await pickerField(page, "Time").fill("17:00");
    await pickerButton(page, "Save").click();
    await question(page).getByRole("button", { name: "This and all later ones", exact: true }).click();
    await says(page, "“Water plants” changed from Fri 5 Mar, 17:00 on.");
    await expectDue(page, "Water plants", "Tomorrow, 17:00 Repeating");
  });

  test("the date picker takes a repeat for a task without one", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await addTasks(page, "Water plants");
    await chooseChangeDate(page, "Water plants");
    await pickerField(page, "Due date").fill("every friday 5pm");
    await expect(pickerField(page, "Due date")).toHaveAccessibleDescription(/^Every week on Friday, from Fri,? 5 March 2027, 17:00$/);
    await pickerButton(page, "Save").click();
    await expect(picker(page)).toHaveCount(0);
    await expectDue(page, "Water plants", "Tomorrow, 17:00 Repeating");
    await waitForSaves(page);
    await page.reload();
    await expectDue(page, "Water plants", "Tomorrow, 17:00 Repeating");
  });

  test("deleting skips one date, ends the repeat, or deletes the task", async ({ page, signedInUser }) => {
    await addWeekly(page, signedInUser.id);
    await chooseAction(page, "Water plants", "Delete…");
    await expect(deleting(page).getByRole("button", { name: "Cancel", exact: true })).toBeFocused();
    await expect(deleting(page).getByRole("button", { name: "End before this one" })).toHaveCount(0);
    await expect(deleting(page)).toContainText("Only Thu 4 Mar goes away.");
    await deleting(page).getByRole("button", { name: "Skip this one", exact: true }).click();
    await says(page, "Skipped Thu 4 Mar. Next: Thu 11 Mar.");
    await expect(page.getByRole("button", { name: "Actions for Water plants", exact: true })).toBeFocused();
    await waitForSaves(page);

    await openCalendar(page);
    const later = section(page, /25 March/).getByRole("button", { name: "Water plants", exact: true });
    await later.click();
    await detail(page).getByRole("button", { name: "Delete task", exact: true }).click();
    await expect(deleting(page)).toContainText("The last one is Thu 18 Mar.");
    await deleting(page).getByRole("button", { name: "End before this one", exact: true }).click();
    await says(page, "“Water plants” ends on Thu 18 Mar.");
    await expect(later).toHaveCount(0);
    await expect(detail(page)).toContainText("This date is no longer there.");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await says(page, "“Water plants” repeats as before.");
    await expect(later).toBeVisible();

    await detail(page).getByRole("button", { name: "Delete task", exact: true }).click();
    await deleting(page).getByRole("button", { name: "Delete the task", exact: true }).click();
    await says(page, "Moved “Water plants” to Trash.");
    await expect(page.getByRole("button", { name: "Water plants", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await says(page, "Restored “Water plants”.");
    await expect(later).toBeVisible();
  });
});
