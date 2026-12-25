import { expect as baseExpect, test } from "./fixtures/auth";
import { dayInMonth, expectView, navigation, openCalendar, rangeHeading, viewButton } from "./fixtures/calendar";
import { BROWSER, openInboxAt } from "./fixtures/dates";
import { addTasks, DESKTOP, detail, titleIn, waitForSaves } from "./fixtures/tasks";

const expect = baseExpect.configure({ timeout: 20_000 });
test.use({ ...BROWSER, ...DESKTOP.use });
test.describe.configure({ timeout: 90_000 });

// It is Thursday, 4 March 2027, 12:00 in Budapest.
test("changes the view after a reload and then Back", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  // Not opened with a query: the server must not have seen the address that Back goes to.
  await openCalendar(page);
  await viewButton(page, "Month").click();
  await expect(rangeHeading(page)).toHaveText("March 2027");
  await expect(page).toHaveURL(/view=month/);
  await navigation(page, "Next month").click();
  await expect(rangeHeading(page)).toHaveText("April 2027");
  await expect(page).toHaveURL(/date=2027-04/);
  await page.reload();
  await expect(rangeHeading(page)).toHaveText("April 2027");
  // Next.js reads the page again on Back, but only if the reload is over. The click has to come right after that.
  await page.waitForLoadState("networkidle");
  await page.goBack();
  await expect(rangeHeading(page)).toHaveText("March 2027");

  await viewButton(page, "Day").click();
  await expect(page).toHaveURL(/view=day/);
  await expectView(page, "Day");
  await viewButton(page, "Agenda").click();
  await expectView(page, "Agenda");
  await page.goBack();
  await expectView(page, "Day");
});

test("keeps every step of an arrow key while the address follows", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await openCalendar(page, "?view=month");
  await dayInMonth(page, "4 March 2027").focus();
  // The address is written 150 ms after a step, so some of these come while the page does not have it yet.
  for (let step = 0; step < 16; step++) await page.keyboard.press("ArrowRight", { delay: 145 + step });
  await expect(dayInMonth(page, "20 March 2027")).toBeFocused();
  await expect(page).toHaveURL("/app/calendar?view=month&date=2027-03-20");
});

test("shows what the address asks for when it is loaded directly, the same on the server and in the browser", async ({
  page,
  signedInUser,
}) => {
  // React reports HTML that differs from its first render as an error.
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openInboxAt(page, signedInUser.id);
  await addTasks(page, "Water plants");
  await titleIn(page, "Water plants").click();
  await expect(page).toHaveURL(/\/app\?task=/);
  await waitForSaves(page);

  await page.reload();
  await expect(detail(page).getByRole("textbox", { name: "Task title" })).toHaveValue("Water plants");
  await openCalendar(page, `?view=month&date=2027-04-10&${new URL(page.url()).searchParams.toString()}`);
  await expect(rangeHeading(page)).toHaveText("April 2027");
  await expect(detail(page).getByRole("textbox", { name: "Task title" })).toHaveValue("Water plants");
  await page.goto("/app/search?q=water");
  await expect(page.getByRole("searchbox")).toHaveValue("water");
  await expect(page.getByRole("button", { name: "Water plants", exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
