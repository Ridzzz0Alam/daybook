import type { Page } from "@playwright/test";
import {
  addButton,
  addDialog,
  block,
  chooseView,
  dayInMonth,
  expectView,
  minuteAt,
  navigation,
  openCalendar,
  rangeHeading,
  section,
  seedCalendar,
  timed,
  titlesIn,
  viewButton,
} from "./fixtures/calendar";
import { expect as baseExpect, test } from "./fixtures/auth";
import { BROWSER, openInboxAt } from "./fixtures/dates";
import { detail, DESKTOP, failSaves, SCREENS, waitForSaves, HAS_COPY, NO_REQUEST } from "./fixtures/tasks";

// In CI, far from the database, each save takes over a second, and reading the calendar waits for the saves before it.
const expect = baseExpect.configure({ timeout: 20_000 });
test.use(BROWSER);
test.describe.configure({ timeout: 90_000 });

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

// It is Thursday, 4 March 2027, 12:00 in Budapest.
const month = {
  inbox: {
    "Pay electricity bill": { dueDate: "2027-03-03" },
    "Prepare slides": { dueDate: "2027-03-04" },
    "Call clinic": timed("2027-03-04T08:00:00Z"),
    "Submit expenses": { ...timed("2027-03-04T07:00:00Z"), completedAt: new Date("2027-03-04T07:30:00Z") },
    Rent: { dueDate: "2027-04-01" },
  },
  work: {
    Conference: { startDate: "2027-03-04", dueDate: "2027-03-09" },
    "Design review": timed("2027-03-04T14:00:00Z", "2027-03-04T13:00:00Z"),
    "Night deploy": timed("2027-03-06T01:00:00Z", "2027-03-05T21:00:00Z"),
  },
};

const widthOf = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth);
const says = (page: Page, text: string | RegExp) =>
  expect(page.getByRole("status").filter({ hasText: text })).toHaveCount(1);
const titled = (page: Page, title: string) => page.getByRole("grid").getByRole("button", { name: title, exact: true });
const dayDialog = (page: Page, date: string) => page.getByRole("dialog", { name: new RegExp(`${date}$`) });

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);
    const { width } = screen.use.viewport;

    test("shows a month, and all tasks of a day in it", async ({ page, signedInUser }) => {
      await openInboxAt(page, signedInUser.id);
      await seedCalendar(signedInUser.id, month);
      await openCalendar(page);
      await chooseView(page, "Month");
      await expect(page).toHaveURL("/app/calendar?view=month");
      await expect(rangeHeading(page)).toHaveText("March 2027");
      await says(page, "Month view, March 2027.");
      await expect(dayInMonth(page, "4 March 2027")).toHaveAccessibleName(/, 5 tasks$/);
      await expect(dayInMonth(page, "4 March 2027")).toHaveAttribute("aria-current", "date");
      await expect(dayInMonth(page, "10 March 2027")).toHaveAccessibleName(/, no tasks$/);
      await expect(dayInMonth(page, "1 April 2027")).toHaveAccessibleName(/, 1 task$/);
      expect(await widthOf(page)).toBe(width);

      const inOrder = [/^Conference/, /^Prepare slides/, /^Submit expenses/, /^Call clinic/, /^Design review/];
      if (width >= 1024) {
        // Two of five have room. A task of several days is one bar in each week.
        await expect(titled(page, "Conference")).toHaveCount(2);
        const bar = await titled(page, "Conference").first().boundingBox();
        const cell = await dayInMonth(page, "4 March 2027").locator("xpath=ancestor::td").boundingBox();
        expect((bar?.width ?? 0) / (cell?.width ?? 1)).toBeCloseTo(4, 0);
        await expect(titled(page, "Pay electricity bill")).toContainText("Overdue · Pay electricity bill");
        await expect(titled(page, "Night deploy")).toContainText("22:00 Night deploy");
        // A click on another day goes there and opens it.
        await dayInMonth(page, "5 March 2027").click();
        await expect(dayDialog(page, "5 March 2027").getByRole("listitem")).toHaveCount(2);
        await page.keyboard.press("Escape");
        await expect(dayInMonth(page, "5 March 2027")).toBeFocused();
        await page.getByRole("button", { name: /^Show 3 more tasks on Thursday,? 4 March 2027$/ }).click();
        const dialog = dayDialog(page, "4 March 2027");
        await expect(dialog.getByRole("listitem").getByRole("button", { name: /^(?!Actions)/ })).toHaveText(inOrder);
        await dialog.getByRole("checkbox", { name: "Complete Prepare slides" }).click();
        await expect(dialog.getByRole("checkbox", { name: "Reopen Prepare slides" })).toBeFocused();
        await dialog.getByRole("button", { name: "Design review", exact: true }).click();
        await expect(dialog).toHaveCount(0);
      } else {
        const chosen = section(page, /4 March 2027, 5 tasks$/);
        await expect(chosen.getByRole("listitem").getByRole("button", { name: /^(?!Actions)/ })).toHaveText(inOrder);
        await expect(chosen).toContainText("Overdue · 09:00");
        await chosen.getByRole("checkbox", { name: "Complete Prepare slides" }).click();
        await expect(chosen.getByRole("checkbox", { name: "Reopen Prepare slides" })).toBeFocused();
        await dayInMonth(page, "5 March 2027").click();
        await says(page, /^Selected Friday,? 5 March 2027, 2 tasks\.$/);
        await expect(titlesIn(page, /5 March 2027/)).toHaveText(["Conference", "Night deploy"]);
        await expect(page).toHaveURL("/app/calendar?view=month&date=2027-03-05");
        // A day of another month goes there.
        await dayInMonth(page, "1 April 2027").click();
        await says(page, /^Selected Thursday,? 1 April 2027, 1 task\.$/);
        await expect(rangeHeading(page)).toHaveText("April 2027");
        await expect(titlesIn(page, /1 April 2027/)).toHaveText(["Rent"]);
        await section(page, /1 April 2027/).getByRole("button", { name: "Rent", exact: true }).click();
      }
      // From then on it listens for Escape.
      await expect(detail(page).getByRole("button", { name: "Close task details" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(detail(page)).toHaveCount(0);
      await expectView(page, "Month");
    });

    test("shows a day with its hours, and tasks at the same time side by side", async ({ page, signedInUser }) => {
      await openInboxAt(page, signedInUser.id);
      const meeting = timed("2027-03-04T14:00:00Z", "2027-03-04T13:00:00Z");
      const others = Object.fromEntries(["A", "B", "C", "D", "E"].map((name) => [`Meeting ${name}`, meeting]));
      await seedCalendar(signedInUser.id, { ...month, inbox: { ...month.inbox, ...others } });
      await openCalendar(page, "?view=day");
      await expect(rangeHeading(page)).toHaveAccessibleName(width < 640 ? /^Thu,? 4 Mar 2027$/ : /^Thursday,? 4 Mar 2027$/);
      await expect(page.getByRole("list", { name: "All-day tasks" }).getByRole("listitem")).toHaveCount(2);
      await expect(page.getByText("No tasks scheduled for this day.")).toHaveCount(0);
      expect(await widthOf(page)).toBe(width);

      expect(await minuteAt(page, block(page, "Call clinic"))).toBe(9 * 60);
      await expect(block(page, "Call clinic")).toContainText("Overdue · 09:00");
      const now = page.locator("[data-now]");
      await expect(now).toBeInViewport();
      expect(Math.abs((await minuteAt(page, now)) - 12 * 60)).toBeLessThanOrEqual(2);

      // Six at once: four or two have a column, and the last column has the others.
      const shown = width < 640 ? 2 : 4;
      const more = page.getByRole("button", { name: `Show ${6 - shown} more overlapping tasks at 14:00`, exact: true });
      await expect(more).toBeVisible();
      expect(await minuteAt(page, more)).toBe(14 * 60);
      await more.click();
      const dialog = dayDialog(page, "4 March 2027");
      await expect(dialog.getByRole("listitem")).toHaveCount(6);
      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(more).toBeFocused();

      const box = block(page, "Submit expenses");
      await box.getByRole("checkbox", { name: "Reopen Submit expenses" }).click();
      await expect(box.getByRole("checkbox", { name: "Complete Submit expenses" })).toBeFocused();
      await expect(box).toContainText("Overdue · 08:00");
      const title = block(page, "Call clinic").getByRole("button", { name: "Call clinic", exact: true });
      await title.click();
      await expect(detail(page).getByRole("textbox", { name: "Task title" })).toHaveValue("Call clinic");
      await expect(detail(page).getByRole("button", { name: "Close task details" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(title).toBeFocused();

      // Over midnight, each day has its part.
      await navigation(page, "Next day").click();
      await says(page, /^Friday,? 5 March 2027\.$/);
      await expect(block(page, "Night deploy")).toContainText("22:00 →");
      expect(await minuteAt(page, block(page, "Night deploy"))).toBe(22 * 60);
      await expect(now).toHaveCount(0);
      await navigation(page, "Next day").click();
      await expect(block(page, "Night deploy")).toContainText("→ 02:00");
      expect(await minuteAt(page, block(page, "Night deploy"))).toBe(0);
    });

    test("adds a task in every view, with a typed date or that of the day", async ({ page, signedInUser }) => {
      await openInboxAt(page, signedInUser.id);
      await seedCalendar(signedInUser.id, { inbox: { Slides: { dueDate: "2027-03-08" } }, work: {} });
      await openCalendar(page);
      const field = addDialog(page).getByRole("textbox", { name: "Title" });
      const due = addDialog(page).getByText(/^Due: /);

      await page.getByRole("button", { name: /^Add task on Monday,? 8 March 2027$/ }).click();
      await expect(field).toBeFocused();
      await expect(due).toHaveText("Due: 8 Mar");
      await field.fill("  ");
      await field.press("Enter");
      await expect(addDialog(page).getByRole("alert")).toHaveText("Title must be between 1 and 500 characters.");
      await field.fill("Buy paint");
      await addDialog(page).getByRole("combobox", { name: "List" }).selectOption("Work");
      await field.press("Enter");
      await expect(addDialog(page)).toHaveCount(0);
      await says(page, "Added “Buy paint”.");
      await expect(titlesIn(page, /8 March 2027/)).toHaveText([/^(Slides|Buy paint)$/, /^(Slides|Buy paint)$/]);
      await expect(page.getByRole("button", { name: /^Add task on Monday,? 8 March 2027$/ })).toBeFocused();
      await expect(section(page, /8 March 2027/)).toContainText("List: Work");

      // The typed date counts, and "Keep as text" takes it away.
      await chooseView(page, "Month");
      await addButton(page).click();
      await expect(due).toHaveText("Due: Today");
      await field.fill("Send report tomorrow 5pm");
      await expect(due).toHaveText("Due: Tomorrow, 17:00");
      expect(await widthOf(page)).toBe(width);
      await field.press("Enter");
      await expect(dayInMonth(page, "5 March 2027")).toHaveAccessibleName(/, 1 task$/);
      await page.getByRole("button", { name: "Keep as text", exact: true }).click();
      await expect(dayInMonth(page, "5 March 2027")).toHaveAccessibleName(/, no tasks$/);

      // Kept as text before saving, it has the date of the hour.
      await chooseView(page, "Day");
      await expect(page.getByText("No tasks scheduled for this day.")).toBeVisible();
      await page.getByRole("button", { name: "Add task at 15:00", exact: true }).click();
      await field.fill("Read tomorrow");
      await addDialog(page).getByRole("button", { name: "Keep “tomorrow” as text", exact: true }).click();
      await expect(due).toHaveText("Due: Today, 15:00");
      await addDialog(page).getByRole("button", { name: "Add", exact: true }).click();
      await expect(block(page, "Read tomorrow")).toContainText("15:00");
      expect(await minuteAt(page, block(page, "Read tomorrow"))).toBe(15 * 60);
      await expect(page.getByText("No tasks scheduled for this day.")).toHaveCount(0);

      await waitForSaves(page);
      await page.reload();
      await expect(block(page, "Read tomorrow")).toContainText("15:00");
      await chooseView(page, "Agenda");
      await expect(titlesIn(page, /^Today, /)).toHaveText(["Read tomorrow"]);
      await expect(section(page, /5 March 2027/)).toHaveCount(0);
    });
  });
}

test.describe(DESKTOP.name, () => {
  test.use(DESKTOP.use);

  test("goes through a month with the keyboard only", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await seedCalendar(signedInUser.id, month);
    await openCalendar(page);
    await viewButton(page, "Month").focus();
    await page.keyboard.press("Enter");
    await expect(rangeHeading(page)).toHaveText("March 2027");
    await expect(viewButton(page, "Month")).toBeFocused();
    await expect(dayInMonth(page, "4 March 2027")).toHaveAccessibleName(/, 5 tasks$/);

    // Past the other views and "Add task", the whole grid is one stop.
    for (let times = 0; times < 6; times++) await page.keyboard.press("Tab");
    await expect(dayInMonth(page, "4 March 2027")).toBeFocused();
    await expect(page.getByRole("grid").locator("[tabindex='0']")).toHaveCount(1);
    for (const [key, date] of [
      ["ArrowRight", "5 March 2027"],
      ["ArrowDown", "12 March 2027"],
      ["Home", "8 March 2027"],
      ["End", "14 March 2027"],
      ["PageDown", "14 April 2027"],
      ["Shift+PageUp", "14 April 2026"],
      ["Shift+PageDown", "14 April 2027"],
      ["PageUp", "14 March 2027"],
    ] as const) {
      await page.keyboard.press(key);
      await expect(dayInMonth(page, date)).toBeFocused();
    }
    await expect(page).toHaveURL("/app/calendar?view=month&date=2027-03-14");

    await page.keyboard.press("Home");
    await expect(dayInMonth(page, "8 March 2027")).toBeFocused();
    await page.keyboard.press("Enter");
    const dialog = dayDialog(page, "8 March 2027");
    await expect(dialog.getByRole("listitem")).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dayInMonth(page, "8 March 2027")).toBeFocused();
    await page.keyboard.press("Enter");
    await dialog.getByRole("button", { name: "Open day view" }).focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/app/calendar?view=day&date=2027-03-08");
    await expect(rangeHeading(page)).toBeFocused();

    // Back goes to the month as it was left, and from there to the agenda.
    await page.goBack();
    await expect(rangeHeading(page)).toHaveText("March 2027");
    await expect(dayInMonth(page, "8 March 2027")).toHaveAttribute("tabindex", "0");
    await page.goBack();
    await expect(page).toHaveURL("/app/calendar");
    await expect(rangeHeading(page)).toHaveText("4 Mar – 2 Apr");

    // A dialog of the month does not stay open over the agenda, and is not there again afterwards.
    await page.goForward();
    await dayInMonth(page, "8 March 2027").press("Enter");
    await expect(dialog).toBeVisible();
    await page.goBack();
    await expect(rangeHeading(page)).toHaveText("4 Mar – 2 Apr");
    await expect(dialog).toHaveCount(0);
    await page.goForward();
    await expect(rangeHeading(page)).toHaveText("March 2027");
    await expect(dialog).toHaveCount(0);
  });

  test("adds at an hour with the keyboard, also at one that happens twice", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await openCalendar(page, "?view=day&date=2027-10-31");
    await expect(page.getByText("No tasks scheduled for this day.")).toBeVisible();
    const hours = page.getByRole("group", { name: "Add at a time" }).getByRole("button");
    await expect(hours).toHaveCount(25);
    await page.getByRole("button", { name: /^Add all-day task on Sunday,? 31 October 2027$/ }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Add task at 08:00", exact: true })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(page.getByRole("button", { name: "Add task at 00:00", exact: true })).toBeFocused();
    for (let times = 0; times < 3; times++) await page.keyboard.press("ArrowDown");
    const second = page.getByRole("button", { name: "Add task at 02:00 GMT+1", exact: true });
    await expect(second).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.type("Check the backup");
    await page.keyboard.press("Enter");
    await expect(second).toBeFocused();
    expect(await minuteAt(page, block(page, "Check the backup"))).toBe(3 * 60);
    await waitForSaves(page);
    await page.reload();
    await expect(block(page, "Check the backup")).toContainText("02:00");
    expect(await minuteAt(page, block(page, "Check the backup"))).toBe(3 * 60);

    await openCalendar(page, "?view=day&date=2027-03-28");
    await expect(hours).toHaveCount(23);
    await expect(page.getByRole("button", { name: "Add task at 02:00", exact: true })).toHaveCount(0);
  });

  test("takes a task away again that could not be added, and offers to try again", async ({ page, signedInUser }) => {
    test.skip(HAS_COPY, NO_REQUEST);
    await openInboxAt(page, signedInUser.id);
    await seedCalendar(signedInUser.id, { inbox: {}, work: { Slides: { dueDate: "2027-03-04" } } });
    await openCalendar(page, "?view=month");
    await expect(dayInMonth(page, "4 March 2027")).toHaveAccessibleName(/, 1 task$/);
    await failSaves(page);
    await addButton(page).click();
    await page.keyboard.type("Buy paint");
    await page.keyboard.press("Enter");
    const alert = page.getByRole("alert").filter({ hasText: "Could not add “Buy paint”." });
    await expect(alert.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(dayInMonth(page, "4 March 2027")).toHaveAccessibleName(/, 1 task$/);
  });
});
