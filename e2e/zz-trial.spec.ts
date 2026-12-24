import { test } from "./fixtures/auth";
import { chooseView, navigation, openCalendar, rangeHeading, viewButton } from "./fixtures/calendar";
import { BROWSER, openInboxAt } from "./fixtures/dates";
test.use({ ...BROWSER, viewport: { width: 1280, height: 800 } });
test.describe.configure({ timeout: 90_000 });
const state = () => JSON.stringify({
  url: location.search,
  pages: [...document.querySelectorAll("h1")].map((h) => `${h.textContent}${(h as HTMLElement).checkVisibility() ? " VISIBLE" : " hidden"}`),
  pressed: [...document.querySelectorAll("[aria-label='Calendar view'] [aria-pressed=true]")].map((b) => b.textContent),
});
for (const wait of [0, 300, 3000])
  test(`wait ${wait}`, async ({ page, signedInUser }) => {
    const log: string[] = [];
    const note = async (name: string, ms = 2000) => { await page.waitForTimeout(ms); log.push(`${name}: ${await page.evaluate(state)}`); };
    await openInboxAt(page, signedInUser.id);
    await openCalendar(page);
    await chooseView(page, "Month");
    await note("month", 700);
    const before = (await rangeHeading(page).textContent()) ?? "";
    await navigation(page, "Next month").click();
    await note("next", 700);
    await page.reload();
    await note("reload", 1500);
    await page.goBack();
    await rangeHeading(page).filter({ hasText: before }).waitFor();
    await note("back", wait);
    await viewButton(page, "Day").click();
    await note("day");
    await viewButton(page, "Agenda").click();
    await note("agenda");
    await page.evaluate(() => history.pushState(null, "", "?view=day&date=2027-08-01"));
    await note("by script");
    await page.goBack();
    await note("back again");
    console.log(`TRIAL ${wait}\n${log.join("\n")}`);
  });
test("no whole page load", async ({ page, signedInUser }) => {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => problems.push(String(e).slice(0, 300)));
  await openInboxAt(page, signedInUser.id);
  const add = page.getByRole("textbox", { name: "Add a task", exact: true });
  for (const t of ["One", "Two"]) { await add.fill(t); await add.press("Enter"); await page.getByRole("button", { name: t, exact: true }).waitFor(); }
  await page.waitForTimeout(1500);
  await page.evaluate(() => { (window as unknown as Record<string, unknown>).mark = 1; });
  const log: string[] = [];
  for (const t of ["One", "Two", "One", "Two"]) {
    await page.getByRole("button", { name: t, exact: true }).first().click();
    await page.waitForTimeout(300);
    await page.evaluate(() => (window as unknown as { next: { router: { refresh(): void } } }).next.router.refresh());
    await page.waitForTimeout(2000);
    const title = await page.getByRole("textbox", { name: "Task title" }).inputValue().catch(() => "-");
    log.push(`${t}: mark=${await page.evaluate(() => (window as unknown as Record<string, unknown>).mark)} shows ${title}`);
  }
  await page.goto("/app/calendar?view=week");
  await page.waitForTimeout(1500);
  log.push(`direct: ${await page.evaluate(state)}`);
  console.log(`TRIAL load\n${log.join("\n")}\nproblems: ${JSON.stringify(problems)}`);
});
