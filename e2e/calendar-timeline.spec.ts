import type { Locator, Page } from "@playwright/test";
import { addButton, addDialog, chooseView, expectView, navigation, openCalendar, rangeHeading, seedCalendar, timed } from "./fixtures/calendar";
import { expect as baseExpect, test } from "./fixtures/auth";
import { BROWSER, openInboxAt } from "./fixtures/dates";
import { addWeekly } from "./fixtures/repeats";
import { DESKTOP, detail, SCREENS, waitForSaves } from "./fixtures/tasks";

// In CI, far from the database, each save takes over a second, and reading the calendar waits for the saves before it.
const expect = baseExpect.configure({ timeout: 20_000 });
test.use(BROWSER);
test.describe.configure({ timeout: 90_000 });

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

// It is Thursday, 4 March 2027, 12:00 in Budapest.
const weeks = {
  inbox: {
    "Pay electricity bill": { dueDate: "2027-03-03" },
    "Prepare slides": timed("2027-03-04T14:00:00Z"),
  },
  work: {
    "Write report": { startDate: "2027-03-22", dueDate: "2027-04-02" },
    Conference: { startDate: "2027-03-04", dueDate: "2027-03-06" },
    "Old project": { startDate: "2027-02-20", dueDate: "2027-03-02" },
  },
};

const timeline = (page: Page) => page.getByRole("region", { name: "Timeline", exact: true });
const group = (page: Page, name: RegExp) => timeline(page).getByRole("region", { name });
const bar = (page: Page, title: string) => timeline(page).getByRole("button", { name: new RegExp(`^${title}, `) });
const box = async (thing: Locator) => {
  const found = await thing.boundingBox();
  if (!found) throw new Error("It is not on the page");
  return found;
};

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);
    const { width } = screen.use.viewport;

    test("shows four weeks by list, and scrolls inside its own area", async ({ page, signedInUser }) => {
      await openInboxAt(page, signedInUser.id);
      await seedCalendar(signedInUser.id, weeks);
      await openCalendar(page);
      await chooseView(page, "Timeline");
      await expect(page).toHaveURL("/app/calendar?view=timeline");
      await expect(rangeHeading(page)).toHaveText("1 – 28 Mar 2027");
      await expectView(page, "Timeline");

      await expect(timeline(page).getByRole("heading")).toHaveText([/^Inbox\s*\(2\)$/, /^Work\s*\(3\)$/]);
      const names = await group(page, /^Work/).getByRole("button").evaluateAll((all) => all.map((each) => each.getAttribute("aria-label")?.replaceAll(/(day),/g, "$1")));
      expect(names).toEqual([
        "Old project, from Saturday 20 February to Tuesday 2 March 2027",
        "Conference, from Thursday 4 March to Saturday 6 March 2027",
        "Write report, from Monday 22 March to Friday 2 April 2027",
      ]);

      // Today is the second day that can be seen, at the right of the names of the lists.
      const today = await box(group(page, /^Work/).locator("[data-today]"));
      const area = await box(timeline(page));
      expect(today.width).toBeGreaterThanOrEqual(39.5);
      const left = area.x + (width >= 1024 ? 160 : 0);
      expect(Math.abs(today.x - left - today.width)).toBeLessThan(3);
      const conference = await box(bar(page, "Conference"));
      expect(Math.abs(conference.x - today.x)).toBeLessThan(4);
      expect(Math.abs(conference.width - 3 * today.width)).toBeLessThan(6);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

      // The names of the lists stay, and a bar that gets the focus comes into view beside them.
      await bar(page, "Write report").focus();
      await expect(bar(page, "Write report")).toBeInViewport();
      await expect(group(page, /^Work/).getByRole("heading")).toBeInViewport({ ratio: 1 });
      await bar(page, "Old project").focus();
      await expect.poll(async () => (await box(bar(page, "Old project"))).x).toBeGreaterThanOrEqual(left - 1);

      await bar(page, "Conference").click();
      await expect(detail(page).getByRole("textbox", { name: "Title" })).toHaveValue("Conference");
      await detail(page).getByRole("button", { name: /^Close/ }).click();
      await expect(bar(page, "Conference")).toBeFocused();
    });

    test("goes to other weeks, and has nothing there", async ({ page, signedInUser }) => {
      await openInboxAt(page, signedInUser.id);
      await seedCalendar(signedInUser.id, weeks);
      await openCalendar(page, "?view=timeline");
      await navigation(page, "Next four weeks").click();
      await expect(rangeHeading(page)).toHaveText("29 Mar – 25 Apr 2027");
      await expect(timeline(page).getByRole("heading")).toHaveText([/^Work\s*\(1\)$/]);
      await navigation(page, "Next four weeks").click();
      await expect(page.getByText("No tasks scheduled in this range.")).toBeVisible();
      await expect(timeline(page)).toHaveCount(0);
      await navigation(page, "Today").click();
      await expect(bar(page, "Conference")).toBeInViewport();
    });
  });
}

test.describe("at one size", () => {
  test.use(DESKTOP.use);

  test("shows 20 tasks of a list at first, and adds a task", async ({ page, signedInUser }) => {
    await openInboxAt(page, signedInUser.id);
    const many = Array.from({ length: 24 }, (_, index) => [`Task ${String(index + 1).padStart(2, "0")}`, { dueDate: "2027-03-05" }]);
    await seedCalendar(signedInUser.id, { inbox: {}, work: Object.fromEntries(many) });
    await openCalendar(page, "?view=timeline");
    const bars = group(page, /^Work/).getByRole("listitem");
    await expect(bars).toHaveCount(20);
    await timeline(page).getByRole("button", { name: "Show 4 more" }).click();
    await expect(bars).toHaveCount(24);
    await expect(bars.nth(20).getByRole("button")).toBeFocused();

    await addButton(page).click();
    await addDialog(page).getByRole("textbox").first().fill("Buy milk");
    await page.keyboard.press("Enter");
    await expect(bar(page, "Buy milk")).toBeVisible();
    await expect(timeline(page).getByRole("heading").first()).toHaveText(/^Inbox\s*\(1\)$/);
  });

  test("has all dates of a repeating task in one row, and the arrow keys scroll", async ({ page, signedInUser }) => {
    await addWeekly(page, signedInUser.id);
    await openCalendar(page, "?view=timeline");
    await expect(timeline(page).getByRole("listitem")).toHaveCount(1);
    await expect(bar(page, "Water plants")).toHaveCount(4);
    await expect(timeline(page).getByRole("heading")).toHaveText(/^Inbox\s*\(1\)$/);

    const offset = () => timeline(page).evaluate((area) => area.scrollLeft);
    const before = await offset();
    await timeline(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect.poll(offset).toBeGreaterThan(before);
  });
});
