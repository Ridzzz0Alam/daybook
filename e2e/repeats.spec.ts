import { expect as baseExpect, test } from "./fixtures/auth";
import { openCalendar, section, titlesIn } from "./fixtures/calendar";
import { BROWSER, dueButton, expectDue, openInboxAt } from "./fixtures/dates";
import {
  chooseAction,
  repeatButton,
  repeatDialog,
  repeatField,
  repeatSelect,
  saveRepeat,
  says,
  setDueDate,
} from "./fixtures/repeats";
import { addTasks, allowSaves, completedTasks, DESKTOP, detail, failSaves, SCREENS, titleIn, waitForSaves } from "./fixtures/tasks";

// In CI, far from the database, each save takes over a second, and saves go one at a time.
const expect = baseExpect.configure({ timeout: 20_000 });
test.use(BROWSER);
test.describe.configure({ timeout: 120_000 });

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

// It is Thursday, 4 March 2027, 12:00 in Budapest. The server's clock is earlier, so no date here is before that day.
for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);
    const { width } = screen.use.viewport;
    const widthOf = () => document.documentElement.scrollWidth;

    test("a task repeats, is completed, taken back and skipped", async ({ page, signedInUser }) => {
      await openInboxAt(page, signedInUser.id);
      await addTasks(page, "Buy milk", "Water plants");
      await setDueDate(page, "Water plants", "2027-03-04");

      await chooseAction(page, "Water plants", "Repeat…");
      await expect(repeatSelect(page, "Repeats")).toBeFocused();
      await expect(repeatSelect(page, "Repeats").locator("option:checked")).toHaveText("Every week on Thursday");
      await expect(repeatDialog(page)).toContainText("Next dates: Thu 4 Mar, Thu 11 Mar, Thu 18 Mar");
      await expect(repeatButton(page, "Stop repeating")).toHaveCount(0);
      expect(await page.evaluate(widthOf)).toBe(width);
      // A week of days fits beside each other.
      await repeatSelect(page, "Repeats").selectOption("Custom");
      const [monday, sunday] = await Promise.all(["Monday", "Sunday"].map((day) => repeatButton(page, day).boundingBox()));
      expect(sunday?.y).toBe(monday?.y);
      await repeatSelect(page, "Repeats").selectOption("Every week on Thursday");
      await saveRepeat(page);
      await says(page, "“Water plants” repeats every week on Thursday.");
      const menu = page.getByRole("button", { name: "Actions for Water plants", exact: true });
      await expect(menu).toBeFocused();
      await expectDue(page, "Water plants", "Today Repeating");
      await menu.click();
      await expect(page.getByRole("menuitem", { name: "Change date…" })).toHaveCount(0);
      await page.keyboard.press("Escape");

      // A double click completes one of them only.
      const box = page.getByRole("checkbox", { name: "Complete Water plants", exact: true });
      await box.dblclick();
      await says(page, "Completed “Water plants”. Next: Thu 11 Mar.");
      await expectDue(page, "Water plants", "11 Mar Repeating");
      await expect(box).not.toBeChecked();
      await expect(box).toBeFocused();
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await says(page, "“Water plants” is due Thu 4 Mar again.");
      await expectDue(page, "Water plants", "Today Repeating");

      await titleIn(page, "Water plants").click();
      await expect(repeatField(page)).toHaveAccessibleName("Repeat, every week on Thursday");
      await expect(detail(page)).toContainText("Next: Thu 11 Mar, Thu 18 Mar");
      await expect(dueButton(page)).toHaveCount(0);
      const skip = detail(page).getByRole("button", { name: "Skip this one", exact: true });
      await skip.click();
      await says(page, "Skipped Thu 4 Mar. Next: Thu 11 Mar.");
      await expect(detail(page)).toContainText("Next: Thu 18 Mar, Thu 25 Mar");
      await expect(skip).toBeFocused();
    });

    test("later dates are in the calendar, and can be completed ahead of time", async ({ page, signedInUser }) => {
      await openInboxAt(page, signedInUser.id);
      await addTasks(page, "Water plants");
      await setDueDate(page, "Water plants", "2027-03-04");
      await chooseAction(page, "Water plants", "Repeat…");
      await saveRepeat(page);
      await waitForSaves(page);

      await openCalendar(page);
      for (const day of [/4 March/, /11 March/, /18 March/, /25 March/]) {
        await expect(titlesIn(page, day)).toHaveText(["Water plants"]);
      }
      const later = section(page, /18 March/);
      await later.getByRole("checkbox", { name: "Complete Water plants" }).click();
      await says(page, "Completed “Water plants” for Thu 18 Mar.");
      await expect(later.getByRole("checkbox", { name: "Reopen Water plants" })).toBeFocused();
      await expect(section(page, /11 March/).getByRole("checkbox", { name: "Complete Water plants" })).toBeVisible();
      await page.getByRole("button", { name: "Undo", exact: true }).click();
      await says(page, "“Water plants” is due Thu 18 Mar again.");
      await expect(later.getByRole("checkbox", { name: "Complete Water plants" })).toBeVisible();

      const opener = later.getByRole("button", { name: "Water plants", exact: true });
      await opener.click();
      await expect(page).toHaveURL(/[?&]task=[^&]+&on=2027-03-18/);
      await expect(detail(page)).toContainText("A later date of a repeating task. The current one is due Thu 4 Mar.");
      await expect(detail(page)).toContainText("Changes here count for every open date.");
      await expect(detail(page).getByRole("button", { name: "Remove due date" })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL("/app/calendar");
      await expect(opener).toBeFocused();

      // A reload keeps it. Once it is skipped, that date is gone.
      await opener.click();
      await page.reload();
      await detail(page).getByRole("button", { name: "Skip this one", exact: true }).click();
      await expect(detail(page)).toContainText("This date is no longer there.");
      await expect(later).toHaveCount(0);
      await detail(page).getByRole("button", { name: "Open the current one", exact: true }).click();
      await expect(page).not.toHaveURL(/on=/);
      await expect(detail(page)).toContainText("Next: Thu 11 Mar, Thu 25 Mar");
    });
  });
}

test.describe(DESKTOP.name, () => {
  test.use(DESKTOP.use);

  test("a week has the later dates too", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await addTasks(page, "Water plants");
    await setDueDate(page, "Water plants", "2027-03-04");
    await chooseAction(page, "Water plants", "Repeat…");
    await repeatSelect(page, "Repeats").selectOption("Every day");
    await saveRepeat(page);
    await waitForSaves(page);

    await openCalendar(page, "?view=week&date=2027-03-10");
    const bars = page.getByRole("list", { name: "All-day tasks" }).getByRole("button", { name: "Water plants", exact: true });
    await expect(bars).toHaveCount(7);
    const wednesday = section(page, /10 March 2027, /).getByRole("button", { name: "Water plants", exact: true });
    await expect(wednesday).toHaveAccessibleDescription(/Repeating/);
    await wednesday.click();
    await expect(page).toHaveURL(/[?&]task=[^&]+&on=2027-03-10/);
    await expect(wednesday).toHaveAttribute("aria-current", "true");
    await expect(bars.and(page.locator("[aria-current]"))).toHaveCount(1);
    await detail(page).getByRole("button", { name: "Skip this one", exact: true }).click();
    await expect(bars).toHaveCount(6);
    await expect(wednesday).toHaveCount(0);
  });

  test("a rule of one's own, by keyboard", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await addTasks(page, "Water plants");
    await setDueDate(page, "Water plants", "2027-03-04");
    const { keyboard } = page;
    await titleIn(page, "Water plants").press("Enter");
    await expect(repeatField(page)).toHaveAccessibleName("Repeat, does not repeat");
    await repeatField(page).press("Enter");
    await expect(repeatSelect(page, "Repeats")).toBeFocused();
    await keyboard.type("Custom");
    await keyboard.press("Tab");
    await expect(repeatDialog(page).getByRole("textbox", { name: "Every", exact: true })).toBeFocused();
    await keyboard.type("0");
    await keyboard.press("Enter");
    await expect(repeatDialog(page).getByRole("alert")).toHaveText("Enter a number from 1 to 999.");
    await expect(repeatDialog(page).getByRole("textbox", { name: "Every", exact: true })).toBeFocused();
    await keyboard.press("ControlOrMeta+A");
    await keyboard.type("2");

    // The last weekday that is pressed stays. Then Monday takes its place, and the due date moves.
    const thursday = repeatButton(page, "Thursday");
    await thursday.press("Space");
    await expect(thursday).toHaveAttribute("aria-pressed", "true");
    await repeatButton(page, "Monday").press("Space");
    await thursday.press("Space");
    await expect(thursday).toHaveAttribute("aria-pressed", "false");
    const moves = "The due date moves from Thu 4 Mar to Mon 8 Mar, the first date that fits.";
    await expect(repeatDialog(page)).toContainText(moves);
    await expect(repeatDialog(page).getByRole("status")).toContainText(`Every 2 weeks on Monday. ${moves} Next dates: Mon 8 Mar`);
    await repeatSelect(page, "Ends").focus();
    await keyboard.type("After");
    await keyboard.press("Tab");
    await keyboard.press("ControlOrMeta+A");
    await keyboard.type("2");
    await expect(repeatDialog(page)).toContainText("Next dates: Mon 8 Mar, Mon 22 Mar. Then it ends.");
    await keyboard.press("Enter");
    await expect(repeatDialog(page)).toHaveCount(0);
    await says(page, "“Water plants” repeats every 2 weeks on Monday, 2 times.");
    await expect(repeatField(page)).toBeFocused();
    await expect(repeatField(page)).toHaveAccessibleName("Repeat, every 2 weeks on Monday, 2 times");
    await keyboard.press("Escape");

    // The second of two is the last one, and goes to the completed tasks.
    const box = page.getByRole("checkbox", { name: "Complete Water plants", exact: true });
    await box.press("Space");
    await says(page, "Completed “Water plants”. Next: Mon 22 Mar.");
    await expect(box).toBeEnabled();
    await expect(box).not.toBeChecked();
    await box.press("Space");
    await says(page, "Completed “Water plants”. It was the last one.");
    await expect(titleIn(page, "Water plants")).toHaveCount(0);
    await page.getByRole("button", { name: "Completed (2)", exact: true }).click();
    await expect(completedTasks(page).getByRole("listitem")).toHaveCount(2);
  });

  test("a rule is changed and stopped, and a failure changes nothing", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await addTasks(page, "Water plants");
    await setDueDate(page, "Water plants", "2027-03-04");
    await chooseAction(page, "Water plants", "Repeat…");
    await saveRepeat(page);
    await waitForSaves(page);

    // The list only knows that the task repeats, so the dialog reads the rule first.
    await page.reload();
    await chooseAction(page, "Water plants", "Repeat…");
    await expect(repeatSelect(page, "Repeats")).toBeFocused();
    await expect(repeatDialog(page)).toContainText("Changes this one and all later ones.");
    await repeatSelect(page, "Repeats").selectOption("Every day");
    await failSaves(page);
    await repeatButton(page, "Save").click();
    await expect(repeatDialog(page).getByRole("alert")).toHaveText("Could not save the repeat. Please try again.");
    await repeatButton(page, "Cancel").click();
    await page.getByRole("checkbox", { name: "Complete Water plants", exact: true }).click();
    await expect(page.locator("main").getByText("Could not complete “Water plants”. Please try again.")).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "Complete Water plants", exact: true })).not.toBeChecked();
    await allowSaves(page);

    await chooseAction(page, "Water plants", "Repeat…");
    await repeatSelect(page, "Repeats").selectOption("Every day");
    await saveRepeat(page);
    await says(page, "“Water plants” repeats every day.");

    await chooseAction(page, "Water plants", "Repeat…");
    await repeatButton(page, "Stop repeating").click();
    const question = page.getByRole("dialog", { name: "Stop repeating?" });
    await expect(question).toContainText("“Water plants” stays, due Thu 4 Mar. Its later dates go away. Completed ones stay.");
    await question.getByRole("button", { name: "Stop repeating", exact: true }).click();
    await says(page, "“Water plants” does not repeat any more.");
    await expect(repeatDialog(page)).toHaveCount(0);
    await expectDue(page, "Water plants", "Today");
  });
});
