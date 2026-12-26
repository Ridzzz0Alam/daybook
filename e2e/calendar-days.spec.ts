import type { Page } from "@playwright/test";
import {
  addButton,
  addDialog,
  block,
  chooseView,
  expectView,
  minuteAt,
  navigation,
  openCalendar,
  rangeHeading,
  section,
  seedCalendar,
  timed,
  viewButton,
  viewSelect,
} from "./fixtures/calendar";
import { expect as baseExpect, test } from "./fixtures/auth";
import { BROWSER, openInboxAt } from "./fixtures/dates";
import { detail, DESKTOP, PHONE, SCREENS, waitForSaves, HAS_COPY } from "./fixtures/tasks";

// In CI, far from the database, each save takes over a second, and reading the calendar waits for the saves before it.
const expect = baseExpect.configure({ timeout: 20_000 });
test.use(BROWSER);
test.describe.configure({ timeout: 90_000 });

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

const meeting = timed("2027-03-05T14:00:00Z", "2027-03-05T13:00:00Z");

// It is Thursday, 4 March 2027, 12:00 in Budapest.
const days = {
  inbox: {
    "Pay electricity bill": { dueDate: "2027-03-02" },
    "Prepare slides": { dueDate: "2027-03-04" },
    "Water plants": { dueDate: "2027-03-04" },
    "Buy milk": { dueDate: "2027-03-04" },
    "Call clinic": timed("2027-03-04T10:30:00Z"),
    ...Object.fromEntries(["A", "B", "C", "D"].map((name) => [`Meeting ${name}`, meeting])),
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
const day = (page: Page, date: string) => section(page, new RegExp(`${date}, `));
const head = (page: Page, date: string) => day(page, date).getByRole("heading").getByRole("button");
/** One of the seven days to choose from. */
const choice = (page: Page, date: string) =>
  page.getByRole("group", { name: "Days of the week" }).getByRole("button", { name: new RegExp(`${date}, `) });
const dayDialog = (page: Page, date: string) => page.getByRole("dialog", { name: new RegExp(`${date}$`) });
const hour = (page: Page, time: string, date: string) =>
  page.getByRole("button", { name: new RegExp(`^Add task at ${time.replace("+", "\\+")} on \\w+,? ${date}$`) });

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);
    const { width } = screen.use.viewport;

    test("shows three days side by side", async ({ page, signedInUser }) => {
      await openInboxAt(page, signedInUser.id);
      await seedCalendar(signedInUser.id, days);
      await openCalendar(page);
      await chooseView(page, "Three days");
      await expect(page).toHaveURL("/app/calendar?view=three-days");
      await expect(rangeHeading(page)).toHaveText("4 – 6 Mar 2027");
      await says(page, "Three days view, 4 March to 6 March 2027.");
      await expectView(page, "Three days");
      await expect(head(page, "4 March 2027")).toHaveAccessibleName(/, 6 tasks$/);
      await expect(head(page, "4 March 2027")).toHaveAttribute("aria-current", "date");
      await expect(head(page, "6 March 2027")).toHaveAccessibleName(/, 2 tasks$/);
      expect(await widthOf(page)).toBe(width);

      // A bar over all three days, one more task, and the number of the others.
      const today = day(page, "4 March 2027");
      const conference = page.getByRole("button", { name: "Conference", exact: true });
      await expect(conference).toHaveCount(1);
      await expect(conference).toHaveAccessibleDescription(/Continues to Tuesday,? 9 March$/);
      const [bar, column] = await Promise.all([conference.boundingBox(), today.boundingBox()]);
      expect((bar?.width ?? 0) / (column?.width ?? 1)).toBeCloseTo(3, 0);
      const more = today.getByRole("button", { name: /^Show 2 more tasks on Thursday,? 4 March 2027$/ });
      await more.click();
      const dialog = dayDialog(page, "4 March 2027");
      await expect(dialog.getByRole("listitem")).toHaveCount(6);
      await dialog.getByRole("button", { name: "Close" }).click();
      await expect(more).toBeFocused();

      // Four at once: two or one have a column, and the last column has the others.
      const shown = width < 1024 ? 1 : 2;
      const overlapping = page.getByRole("button", { name: `Show ${4 - shown} more overlapping tasks at 14:00`, exact: true });
      expect(await minuteAt(page, overlapping)).toBe(14 * 60);
      await overlapping.click();
      await expect(dayDialog(page, "5 March 2027").getByRole("listitem")).toHaveCount(4);
      await page.keyboard.press("Escape");
      await expect(overlapping).toBeFocused();

      // Over midnight, each day has its part. The line for now is in one column.
      await expect(day(page, "5 March 2027").getByRole("listitem").filter({ hasText: "Night deploy" })).toContainText("22:00 →");
      await expect(day(page, "6 March 2027").getByRole("listitem").filter({ hasText: "Night deploy" })).toContainText("→ 02:00");
      await expect(page.locator("[data-now]")).toHaveCount(1);
      await expect(today.locator("[data-now]")).toBeInViewport();

      const review = block(page, "Design review");
      await review.getByRole("checkbox", { name: "Complete Design review" }).click();
      await expect(review.getByRole("checkbox", { name: "Reopen Design review" })).toBeFocused();
      const title = review.getByRole("button", { name: "Design review", exact: true });
      await title.click();
      await expect(detail(page).getByRole("textbox", { name: "Task title" })).toHaveValue("Design review");
      await expect(detail(page).getByRole("button", { name: "Close task details" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(title).toBeFocused();

      // At an hour, and for a day.
      await hour(page, "16:00", "5 March 2027").click();
      await expect(addDialog(page).getByText("Due: Tomorrow, 16:00")).toBeVisible();
      await page.keyboard.type("Buy paint");
      await page.keyboard.press("Enter");
      await expect(day(page, "5 March 2027").getByRole("listitem").filter({ hasText: "Buy paint" })).toContainText("16:00");
      expect(await minuteAt(page, block(page, "Buy paint"))).toBe(16 * 60);
      await day(page, "6 March 2027").getByRole("button", { name: /^Add task on Saturday,? 6 March 2027$/ }).click();
      await expect(addDialog(page).getByText("Due: 6 Mar")).toBeVisible();
      await page.keyboard.type("Rest");
      await page.keyboard.press("Enter");
      await expect(head(page, "6 March 2027")).toHaveAccessibleName(/, 3 tasks$/);

      await waitForSaves(page);
      await navigation(page, "Next three days").click();
      await expect(page).toHaveURL("/app/calendar?view=three-days&date=2027-03-07");
      await says(page, "7 March to 9 March 2027.");
      await page.reload();
      await expect(rangeHeading(page)).toHaveText("7 – 9 Mar 2027");
      await navigation(page, "Previous three days").click();
      await expect(head(page, "6 March 2027")).toHaveAccessibleName(/, 3 tasks$/);
      await head(page, "5 March 2027").click();
      await expect(page).toHaveURL("/app/calendar?view=day&date=2027-03-05");
      await expectView(page, "Day");
    });
  });
}

test.describe(DESKTOP.name, () => {
  test.use(DESKTOP.use);

  test("shows a week in seven columns", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await seedCalendar(signedInUser.id, days);
    await openCalendar(page, "?view=week");
    await expect(rangeHeading(page)).toHaveText("1 – 7 Mar 2027");
    await expect(page.locator("main section")).toHaveCount(7);
    await expect(head(page, "1 March 2027")).toHaveAccessibleName(/^Monday,? 1 March 2027, no tasks$/);
    expect(await widthOf(page)).toBe(DESKTOP.use.viewport.width);

    // Two columns at most, and in those there is no room for a checkbox.
    await expect(page.getByRole("button", { name: "Show 3 more overlapping tasks at 14:00", exact: true })).toBeVisible();
    await expect(block(page, "Meeting").getByRole("checkbox")).toHaveCount(0);
    await expect(block(page, "Design review").getByRole("checkbox")).toBeVisible();

    // Beside an open task there is no room for the buttons.
    await block(page, "Design review").getByRole("button", { name: "Design review", exact: true }).click();
    await expect(viewSelect(page)).toHaveValue("week");
    await expect(viewButton(page, "Week")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(viewButton(page, "Week")).toHaveAttribute("aria-pressed", "true");

    // Back closes the list of a day, also if the week stays the same.
    await navigation(page, "Previous week").click();
    await expect(page.getByText("No tasks scheduled for these days.")).toBeVisible();
    await navigation(page, "Next week").click();
    await navigation(page, "Today").click();
    await expect(page).toHaveURL("/app/calendar?view=week");
    await page.getByRole("button", { name: /^Show 2 more tasks on Thursday,? 4 March 2027$/ }).click();
    await expect(dayDialog(page, "4 March 2027")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL("/app/calendar?view=week&date=2027-03-04");
    await expect(dayDialog(page, "4 March 2027")).toHaveCount(0);
  });

  test("goes through the hours of a week with the keyboard only", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await openCalendar(page, "?view=week");
    await expect(page.getByText("No tasks scheduled for these days.")).toBeVisible();
    await expect(page.locator("[data-hour][tabindex='0']")).toHaveCount(1);

    // The head and the "+" of today, and then its hours.
    await head(page, "4 March 2027").focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(hour(page, "12:00", "4 March 2027")).toBeFocused();
    for (const [key, time, date] of [
      ["ArrowDown", "13:00", "4 March 2027"],
      ["ArrowRight", "13:00", "5 March 2027"],
      ["End", "23:00", "5 March 2027"],
      ["ArrowDown", "23:00", "5 March 2027"],
      ["Home", "00:00", "5 March 2027"],
      ["ArrowRight", "00:00", "6 March 2027"],
      ["ArrowRight", "00:00", "7 March 2027"],
      ["ArrowRight", "00:00", "7 March 2027"],
      ["ArrowDown", "01:00", "7 March 2027"],
      ["ArrowLeft", "01:00", "6 March 2027"],
    ] as const) {
      await page.keyboard.press(key);
      await expect(hour(page, time, date)).toBeFocused();
    }
    await expect(page.locator("[data-hour][tabindex='0']")).toHaveCount(1);
    // It is not behind the heads of the columns.
    const [slot, top] = await Promise.all([
      hour(page, "01:00", "6 March 2027").boundingBox(),
      head(page, "6 March 2027").boundingBox(),
    ]);
    expect(slot?.y ?? 0).toBeGreaterThanOrEqual((top?.y ?? 0) + (top?.height ?? 0));

    await page.keyboard.press("Enter");
    await page.keyboard.type("Check the backup");
    await page.keyboard.press("Enter");
    await expect(hour(page, "01:00", "6 March 2027")).toBeFocused();
    await expect(block(page, "Check the backup")).toContainText("01:00");
    await expect(page.getByText("No tasks scheduled for these days.")).toHaveCount(0);
  });

  test("gives a day on which the clocks change its own hours", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await seedCalendar(signedInUser.id, {
      inbox: {
        "First backup": timed("2027-10-31T00:30:00Z"),
        "Second backup": timed("2027-10-31T01:30:00Z"),
        "Saturday lunch": timed("2027-10-30T10:00:00Z"),
        "Sunday lunch": timed("2027-10-31T11:00:00Z"),
      },
      work: {},
    });
    await openCalendar(page, "?view=week&date=2027-10-31");
    await expect(rangeHeading(page)).toHaveText("25 – 31 Oct 2027");
    const sunday = day(page, "31 October 2027");
    await expect(sunday.locator("[data-hour]")).toHaveCount(25);
    await expect(sunday.locator("[data-own-hour]")).toHaveCount(25);
    await expect(page.locator("[data-own-hour]")).toHaveCount(25);
    for (const [title, minute] of [
      ["First backup", 150],
      ["Second backup", 210],
      ["Saturday lunch", 12 * 60],
      ["Sunday lunch", 13 * 60],
    ] as const) {
      await expect(block(page, title)).toHaveCount(1);
      expect(await minuteAt(page, block(page, title))).toBe(minute);
    }
    // The same time on the clock is one row further down.
    await hour(page, "14:00", "30 October 2027").focus();
    await page.keyboard.press("ArrowRight");
    await expect(hour(page, "14:00", "31 October 2027")).toBeFocused();
    await expect(hour(page, "02:00 GMT+1", "31 October 2027")).toHaveCount(1);

    await openCalendar(page, "?view=week&date=2027-03-28");
    await expect(day(page, "28 March 2027").locator("[data-hour]")).toHaveCount(23);
    await expect(hour(page, "02:00", "28 March 2027")).toHaveCount(0);
  });
});

test.describe(PHONE.name, () => {
  test.use(PHONE.use);

  test("shows a week as seven days, with the hours of one", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    await seedCalendar(signedInUser.id, days);
    await openCalendar(page);
    await chooseView(page, "Week");
    await expect(page).toHaveURL("/app/calendar?view=week");
    await expect(rangeHeading(page)).toHaveText("1 – 7 Mar 2027");
    await says(page, "Week view, 1 March to 7 March 2027.");
    expect(await widthOf(page)).toBe(PHONE.use.viewport.width);
    await expect(choice(page, "4 March 2027")).toHaveAttribute("aria-pressed", "true");
    await expect(choice(page, "4 March 2027")).toHaveAccessibleName(/, 6 tasks$/);
    const box = await choice(page, "1 March 2027").boundingBox();
    expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(44);
    await expect(block(page, "Design review")).toBeVisible();

    await choice(page, "5 March 2027").click();
    await says(page, /^Selected Friday,? 5 March 2027, 6 tasks\.$/);
    await expect(block(page, "Night deploy")).toContainText("22:00 →");
    await expect(block(page, "Design review")).toHaveCount(0);
    await expect(page).toHaveURL("/app/calendar?view=week&date=2027-03-05");
    for (const [key, date] of [
      ["ArrowRight", "6 March 2027"],
      ["End", "7 March 2027"],
      ["ArrowRight", "7 March 2027"],
      ["Home", "1 March 2027"],
      ["ArrowLeft", "1 March 2027"],
    ] as const) {
      await page.keyboard.press(key);
      await expect(choice(page, date)).toBeFocused();
      await expect(choice(page, date)).toHaveAttribute("aria-pressed", "true");
    }
    await expect(page.getByText("No tasks scheduled for this day.")).toBeVisible();
    await expect(page).toHaveURL("/app/calendar?view=week&date=2027-03-01");

    await addButton(page).click();
    await expect(addDialog(page).getByText("Due: 1 Mar")).toBeVisible();
    await page.keyboard.type("Buy paint");
    await page.keyboard.press("Enter");
    await expect(choice(page, "1 March 2027")).toHaveAccessibleName(/, 1 task$/);
    await waitForSaves(page);

    // The rest is about waiting for the next week.
    if (HAS_COPY) return;
    // Until the next week is there, the days from before stand for its days.
    const { promise: held, resolve: release } = Promise.withResolvers<void>();
    await page.route(/\/api\/web\/calendar/, async (route) => {
      await held;
      await route.continue();
    });
    await navigation(page, "Next week").click();
    await expect(page).toHaveURL("/app/calendar?view=week&date=2027-03-08");
    await choice(page, "3 March 2027").click();
    await expect(page).toHaveURL("/app/calendar?view=week&date=2027-03-10");
    release();
    await expect(choice(page, "10 March 2027")).toHaveAttribute("aria-pressed", "true");
    await page.goBack();
    await expect(choice(page, "1 March 2027")).toHaveAttribute("aria-pressed", "true");
    // Going from day to day made no entries of its own.
    await page.goBack();
    await expect(page).toHaveURL("/app/calendar");
    await expectView(page, "Agenda");
  });
});
