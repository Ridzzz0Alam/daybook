import {
  addButton,
  dayInMonth,
  navigation,
  openCalendar,
  rangeHeading,
  section,
  sections,
  seedCalendar,
  timed,
  titlesIn,
  viewButton,
} from "./fixtures/calendar";
import { expect as baseExpect, test } from "./fixtures/auth";
import { BROWSER, chooseChangeDate, openInboxAt, picker, pickerButton, pickerField, savePicker } from "./fixtures/dates";
import {
  allowSaves,
  detail,
  DESKTOP,
  failSaves,
  PHONE,
  SCREENS,
  waitForSaves,
  HAS_COPY,
  NO_REQUEST,
  catchUp,
} from "./fixtures/tasks";

// In CI, far from the database, each save takes over a second, and reading the calendar waits for the saves before it.
const expect = baseExpect.configure({ timeout: 20_000 });
test.use(BROWSER);
test.describe.configure({ timeout: 90_000 });

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

// It is Thursday, 4 March 2027, 12:00 in Budapest.
const week = {
  inbox: {
    "Pay electricity bill": { dueDate: "2027-03-03" },
    "Call clinic": timed("2027-03-04T08:00:00Z"),
    "Prepare slides": { dueDate: "2027-03-04" },
    "Submit expenses": { ...timed("2027-03-04T07:00:00Z"), completedAt: new Date("2027-03-04T07:30:00Z") },
    "No date": {},
  },
  work: {
    Conference: { startDate: "2027-03-04", dueDate: "2027-03-06" },
    "Design review": { ...timed("2027-03-04T14:00:00Z", "2027-03-04T13:00:00Z"), priority: 3 as const },
    "Night deploy": timed("2027-03-06T01:00:00Z", "2027-03-05T21:00:00Z"),
    "Next month": { dueDate: "2027-04-10" },
  },
};
const TODAY = /^Today, /;

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("shows the tasks of every list by day, opens and changes them", async ({ page, signedInUser }) => {
      const { width } = screen.use.viewport;
      await openInboxAt(page, signedInUser.id);
      await seedCalendar(signedInUser.id, week);
      await catchUp(page);
      if (width < 1024) await page.getByRole("button", { name: "Open navigation" }).click();
      await page.getByRole("link", { name: "Calendar", exact: true }).click();
      // By its name: for a moment, the heading of the page before is there too.
      await expect(page.getByRole("heading", { level: 1, name: "4 Mar – 2 Apr", exact: true })).toBeVisible();
      await expect(page).toHaveTitle("Calendar — Daybook");
      await expect(page).toHaveURL("/app/calendar");

      await expect(sections(page)).toHaveCount(4);
      await expect(titlesIn(page, "Overdue (2)")).toHaveText(["Pay electricity bill", "Call clinic"]);
      await expect(titlesIn(page, TODAY)).toHaveText([
        "Conference",
        "Prepare slides",
        "Submit expenses",
        "Design review",
      ]);
      await expect(section(page, TODAY)).toHaveAccessibleName(/^Today, Thursday,? 4 March 2027, 4 tasks/);
      await expect(titlesIn(page, /^Tomorrow, /)).toHaveText(["Conference", "Night deploy"]);
      await expect(titlesIn(page, /6 March 2027/)).toHaveText(["Conference", "Night deploy"]);
      const title = (name: string) => section(page, TODAY).getByRole("button", { name, exact: true });
      await expect(title("Conference")).toHaveAccessibleDescription("All day · Day 1 of 3, List: Work");
      await expect(title("Design review")).toHaveAccessibleDescription("14:00 to 15:00, List: Work, Priority: High");
      await expect(title("Submit expenses")).toHaveAccessibleDescription("08:00, Completed, List: Inbox");
      await expect(section(page, /6 March 2027/)).toContainText("→ 02:00");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

      // The time is beside the title on a wide screen, and below it on a phone.
      const row = section(page, TODAY).getByRole("listitem").filter({ hasText: "Design review" });
      const [name, time] = await Promise.all([
        row.getByText("Design review", { exact: true }).first().boundingBox(),
        row.getByText("14:00–15:00").boundingBox(),
      ]);
      if (!name || !time) throw new Error("They are not on the page");
      if (width < 640) expect(time.y).toBeGreaterThanOrEqual(name.y + name.height);
      else expect(time.x + time.width).toBeLessThanOrEqual(name.x);

      // A task of several days gives the focus back to the row that it was opened from.
      const second = section(page, /^Tomorrow, /).getByRole("button", { name: "Conference", exact: true });
      await second.click();
      await expect(detail(page).getByRole("textbox", { name: "Task title" })).toHaveValue("Conference");
      await expect(page).toHaveURL(/\/app\/calendar\?task=/);
      await expect(detail(page).getByRole("button", { name: "Close task details" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(detail(page)).toHaveCount(0);
      await expect(second).toBeFocused();

      // Completed on time, it stays. Overdue, it goes to its own day if that is shown.
      await section(page, TODAY).getByRole("checkbox", { name: "Complete Prepare slides" }).check();
      await expect(page.getByRole("checkbox", { name: "Reopen Prepare slides" })).toBeFocused();
      await section(page, "Overdue (2)").getByRole("checkbox", { name: "Complete Call clinic" }).click();
      await expect(titlesIn(page, "Overdue (1)")).toHaveText(["Pay electricity bill"]);
      await expect(page.getByRole("checkbox", { name: "Complete Pay electricity bill" })).toBeFocused();
      await expect(titlesIn(page, TODAY)).toHaveText([
        "Conference",
        "Prepare slides",
        "Submit expenses",
        "Call clinic",
        "Design review",
      ]);
      await section(page, TODAY).getByRole("checkbox", { name: "Reopen Call clinic" }).click();
      await expect(section(page, "Overdue (2)").getByRole("checkbox", { name: "Complete Call clinic" })).toBeFocused();

      await waitForSaves(page);
      await page.reload();
      await expect(titlesIn(page, "Overdue (2)")).toHaveText(["Pay electricity bill", "Call clinic"]);
      await expect(page.getByRole("checkbox", { name: "Reopen Prepare slides" })).toBeChecked();
    });
  });
}

test("goes through the periods with the keyboard only, and Back returns", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await seedCalendar(signedInUser.id, week);
  await catchUp(page);
  await openCalendar(page);
  const says = (text: string) => expect(page.getByRole("status").filter({ hasText: text })).toHaveCount(1);

  await navigation(page, "Next period").focus();
  await page.keyboard.press("Enter");
  await expect(rangeHeading(page)).toHaveText("3 Apr – 2 May");
  await expect(page).toHaveURL("/app/calendar?view=agenda&date=2027-04-03");
  await expect(sections(page)).toHaveCount(1);
  await expect(titlesIn(page, /10 April 2027/)).toHaveText(["Next month"]);
  await says("3 April to 2 May 2027.");
  await expect(navigation(page, "Next period")).toBeFocused();
  await page.reload();
  await expect(rangeHeading(page)).toHaveText("3 Apr – 2 May");

  await navigation(page, "Today").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/app/calendar?view=agenda");
  await expect(rangeHeading(page)).toHaveText("4 Mar – 2 Apr");
  await expect(navigation(page, "Today")).toBeFocused();
  await expect(titlesIn(page, "Overdue (2)")).toHaveCount(2);

  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Space");
  await expect(rangeHeading(page)).toHaveText("2 Feb – 3 Mar");
  await expect(titlesIn(page, "Overdue (2)")).toHaveCount(2);
  await page.goBack();
  await expect(rangeHeading(page)).toHaveText("4 Mar – 2 Apr");

  // From the bar to the first task, its checkbox before its title.
  await addButton(page).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("checkbox", { name: "Complete Pay electricity bill" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.getByRole("checkbox", { name: "Complete Call clinic" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(rangeHeading(page)).toBeFocused();
});

test("loads more days, up to 366", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await seedCalendar(signedInUser.id, week);
  await catchUp(page);
  await openCalendar(page);
  const more = page.getByRole("button", { name: "Load 30 more days" });

  if (!HAS_COPY) await page.route(/\/api\/web\/calendar/, (route) => route.fulfill({ status: 500, body: "" }));
  await more.focus();
  await page.keyboard.press("Enter");
  if (!HAS_COPY) {
    await expect(page.getByRole("alert").filter({ hasText: "Could not load more days." })).toBeVisible();
    await expect(titlesIn(page, TODAY)).toHaveCount(4);
    await expect(page.getByRole("button", { name: "Try again" })).toBeFocused();
    await page.unroute(/\/api\/web\/calendar/);
    await page.keyboard.press("Enter");
  }
  await expect(titlesIn(page, /10 April 2027/)).toHaveText(["Next month"]);
  await expect(rangeHeading(page)).toHaveText("4 Mar – 2 May");
  await expect(more).toBeFocused();

  for (let times = 0; times < 11; times++) {
    await expect(more).toBeVisible();
    await more.click();
  }
  await expect(rangeHeading(page)).toHaveText("4 Mar 2027 – 3 Mar 2028");
  await expect(more).toHaveCount(0);
});

test("changes the date, the list and the tasks themselves, as the list does", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await seedCalendar(signedInUser.id, week);
  await catchUp(page);
  await openCalendar(page);

  await chooseChangeDate(page, "Prepare slides");
  await pickerField(page, "Due date").fill("2027-03-09");
  await savePicker(page);
  await expect(titlesIn(page, /9 March 2027/)).toHaveText(["Prepare slides"]);
  await expect(titlesIn(page, TODAY)).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Actions for Prepare slides" })).toBeFocused();

  await chooseChangeDate(page, "Prepare slides");
  await pickerButton(page, "Remove").click();
  await expect(section(page, /9 March 2027/)).toHaveCount(0);
  await expect(rangeHeading(page)).toBeFocused();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(titlesIn(page, /9 March 2027/)).toHaveText(["Prepare slides"]);

  await page.getByRole("button", { name: "Actions for Prepare slides" }).click();
  await page.getByRole("menuitem", { name: "Move to list…" }).click();
  const move = page.getByRole("dialog", { name: "Move “Prepare slides”" });
  await move.getByRole("combobox", { name: "List" }).selectOption("Work");
  await move.getByRole("button", { name: "Move" }).click();
  await expect(section(page, /9 March 2027/)).toContainText("List: Work");

  await page.getByRole("button", { name: "Actions for Call clinic" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(section(page, "Overdue (1)")).toBeVisible();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(titlesIn(page, "Overdue (2)")).toHaveText(["Pay electricity bill", "Call clinic"]);
  await waitForSaves(page);

  await page.getByRole("link", { name: "Work", exact: true }).click();
  const inWork = page.getByRole("list", { name: "Open tasks" });
  await expect(inWork.getByRole("button", { name: "Prepare slides", exact: true })).toHaveAccessibleDescription("Due: 9 Mar");
});

test("goes back when a change is not saved", async ({ page, signedInUser }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await openInboxAt(page, signedInUser.id);
  await seedCalendar(signedInUser.id, week);
  await catchUp(page);
  await openCalendar(page);
  await failSaves(page);

  await section(page, TODAY).getByRole("checkbox", { name: "Complete Prepare slides" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Could not complete “Prepare slides”." })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Complete Prepare slides" })).not.toBeChecked();

  // In the list of a day, the message is there and not only on the page behind it.
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(page.getByRole("button", { name: "Dismiss" })).toHaveCount(0);
  await viewButton(page, "Month").click();
  await dayInMonth(page, "4 March 2027").click();
  const dayTasks = page.getByRole("dialog", { name: /4 March 2027$/ });
  await dayTasks.getByRole("checkbox", { name: "Complete Prepare slides" }).click();
  await expect(dayTasks.getByRole("alert").filter({ hasText: "Could not complete “Prepare slides”." })).toBeVisible();
  await expect(dayTasks.getByRole("checkbox", { name: "Complete Prepare slides" })).not.toBeChecked();
  await dayTasks.getByRole("button", { name: "Close" }).click();
  await viewButton(page, "Agenda").click();

  await chooseChangeDate(page, "Prepare slides");
  await pickerButton(page, "Tomorrow").click();
  await pickerButton(page, "Save").click();
  await expect(picker(page).getByRole("alert")).toHaveText("Could not save date. Please try again.");
  await allowSaves(page);
  await savePicker(page);
  await expect(titlesIn(page, /^Tomorrow, /)).toHaveText(["Conference", "Prepare slides", "Night deploy"]);
});

test.describe(PHONE.name, () => {
  test.use(PHONE.use);

  test("says that there is nothing, that it could not load, and leaves out what an address gets wrong", async ({
    page,
    signedInUser,
  }) => {
    await openInboxAt(page, signedInUser.id);
    if (!HAS_COPY) await page.route(/\/api\/web\/calendar/, (route) => route.fulfill({ status: 500, body: "" }));
    await page.goto("/app/calendar?view=year&date=2027-02-30");
    await expect(page).toHaveURL("/app/calendar");
    await expect(rangeHeading(page)).toHaveText("4 Mar – 2 Apr");
    if (!HAS_COPY) {
      const alert = page.getByRole("alert").filter({ hasText: "Could not load calendar tasks. Please try again." });
      await expect(alert).toBeVisible();
      await page.unroute(/\/api\/web\/calendar/);
      await alert.getByRole("button", { name: "Try again" }).click();
    }
    await expect(page.getByText("No tasks scheduled in this range.")).toBeVisible();
    await expect(page.getByText("Add a task for this period, or move to another date.")).toBeVisible();

    await page.goto("/app/calendar?date=2099-12-20");
    await expect(rangeHeading(page)).toHaveText("20 Dec – 31 Dec 2099");
    await expect(navigation(page, "Next period")).toHaveAttribute("aria-disabled", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(PHONE.use.viewport.width);
  });
});

test.describe(DESKTOP.name, () => {
  test.use(DESKTOP.use);

  test("goes on to the next day at midnight, unless the address has a date", async ({ page, context, signedInUser }) => {
    // 23:50 in Budapest.
    const late = new Date("2027-03-04T22:50:00Z");
    await openInboxAt(page, signedInUser.id, late);
    await seedCalendar(signedInUser.id, { inbox: { Slides: { dueDate: "2027-03-04" }, Lunch: { dueDate: "2027-03-05" } }, work: {} });
    await openCalendar(page);
    const fixed = await context.newPage();
    await openCalendar(fixed, "?date=2027-03-04");
    for (const tab of [page, fixed]) await expect(titlesIn(tab, TODAY)).toHaveText(["Slides"]);

    // Both tabs have the same clock.
    await context.clock.pauseAt(new Date("2027-03-04T22:59:30Z"));
    await context.clock.runFor(31_000);
    await context.clock.resume();
    for (const tab of [page, fixed]) {
      await expect(titlesIn(tab, TODAY)).toHaveText(["Lunch"]);
      await expect(titlesIn(tab, "Overdue (1)")).toHaveText(["Slides"]);
    }
    await expect(rangeHeading(page)).toHaveText("5 Mar – 3 Apr");
    await expect(rangeHeading(fixed)).toHaveText("4 Mar – 2 Apr");
    await fixed.close();
  });
});
