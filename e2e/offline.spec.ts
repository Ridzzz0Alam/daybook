import type { BrowserContext, Page } from "@playwright/test";
import { expect as baseExpect, test } from "./fixtures/auth";
import { setDueDate, repeatSelect, chooseAction, saveRepeat } from "./fixtures/repeats";
import { addTasks, detail, HAS_COPY, openInbox, openTasks, quickAdd, titleIn, titlesOf, waitForSaves } from "./fixtures/tasks";

// The screens with the copy on the device (005-T4b): the page is open, and then the connection goes away.

const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });
test.skip(!HAS_COPY, "The app was built without it");

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const link = (page: Page, name: string | RegExp) => page.getByRole("navigation").getByRole("link", { name });
const hasCopy = (page: Page) => expect.poll(() => page.evaluate(() => window.daybookDevice !== undefined)).toBe(true);

async function openWithCopy(page: Page) {
  await openInbox(page);
  await hasCopy(page);
}

/** Every request but those that only try to sync. */
function requestsOf(context: BrowserContext): string[] {
  const urls: string[] = [];
  context.on("request", (request) => {
    if (!request.url().includes("/api/sync/")) urls.push(request.url());
  });
  return urls;
}

test("everything works offline on every page, and another browser gets it afterwards", async ({ page, context, browser, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openWithCopy(page);
  await context.setOffline(true);
  const requests = requestsOf(context);

  await addTasks(page, "Milk", "Trip");
  await page.getByRole("button", { name: "New list" }).click();
  await page.getByRole("textbox", { name: "List name" }).fill("Work");
  await page.keyboard.press("Enter");
  await expect(heading(page, "Work")).toBeVisible();
  await expect(page).toHaveTitle("Work — Daybook");
  await addTasks(page, "Report");

  await titleIn(page, "Report").click();
  await detail(page).getByRole("textbox", { name: "Notes" }).fill("With café numbers");
  await detail(page).getByRole("textbox", { name: "Add a subtask" }).fill("Draft");
  await page.keyboard.press("Enter");
  await detail(page).getByRole("combobox", { name: "Add tag" }).fill("office");
  await page.keyboard.press("Enter");
  await expect(detail(page).getByRole("list", { name: "Tags of this task" }).getByRole("listitem")).toHaveCount(1);
  await setDueDate(page, "Report", "2030-03-04");

  await link(page, "#office").click();
  await expect(heading(page, "#office")).toBeVisible();
  await expect(page.getByRole("list", { name: "Tasks with this tag" }).getByRole("listitem")).toHaveText([/^Report/]);

  await link(page, "Search").click();
  await page.getByRole("searchbox", { name: "Search tasks and notes" }).fill("cafe");
  await expect(page.getByRole("list", { name: "Search results" }).getByRole("listitem")).toHaveText([/^Report.*Matched in notes/]);

  await link(page, /^Inbox/).click();
  await expect(titlesOf(page)).toHaveText(["Trip", "Milk"]);
  await page.getByRole("checkbox", { name: "Complete Milk" }).click();
  await chooseAction(page, "Trip", "Delete");
  await expect(openTasks(page)).toHaveCount(0);
  await link(page, "Trash").click();
  await expect(page.getByRole("list", { name: "Deleted items" }).getByRole("listitem")).toHaveText([/^Trip/]);
  // Only the server can do this.
  await page.getByRole("button", { name: "Empty trash" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Empty trash" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveText("Could not complete that action. Please try again.");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: /^Restore/ }).click();

  await page.goBack();
  await expect(page).toHaveTitle("Inbox — Daybook");
  await expect(titlesOf(page)).toHaveText(["Trip"]);
  expect(requests).toEqual([]);

  await context.setOffline(false);
  await waitForSaves(page);
  const other = await browser.newContext({ storageState: await context.storageState() });
  const phone = await other.newPage();
  await openInbox(phone);
  await expect(titlesOf(phone)).toHaveText(["Trip"]);
  await phone.getByRole("button", { name: "Completed (1)" }).click();
  await link(phone, /^Work/).click();
  await expect(titleIn(phone, "Report")).toHaveAccessibleDescription(/Mar 4, 2030/);
  await titleIn(phone, "Report").click();
  await expect(detail(phone).getByRole("textbox", { name: "Notes" })).toHaveValue("With café numbers");
  await expect(detail(phone).getByRole("button", { name: "Draft", exact: true })).toBeVisible();
  await waitForSaves(phone);
  await other.close();
});

test("a completed date that is not saved yet can only be read, and undone", async ({ page, context, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openWithCopy(page);
  await addTasks(page, "Water plants");
  await setDueDate(page, "Water plants", "2030-03-04");
  await chooseAction(page, "Water plants", "Repeat…");
  await repeatSelect(page, "Repeats").selectOption("Every day");
  await saveRepeat(page);
  await waitForSaves(page);

  await context.setOffline(true);
  const box = page.getByRole("checkbox", { name: "Complete Water plants" });
  await box.click();
  await expect(titleIn(page, "Water plants")).toHaveAccessibleDescription(/Mar 5, 2030/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(titleIn(page, "Water plants")).toHaveAccessibleDescription(/Mar 4, 2030/);
  await expect(page.getByRole("button", { name: /^Completed/ })).toHaveCount(0);

  await box.click();
  await page.getByRole("button", { name: "Completed (1)" }).click();
  const completed = page.getByRole("list", { name: "Completed tasks" });
  await expect(completed.getByRole("checkbox")).toBeDisabled();
  await expect(completed.getByRole("button", { name: "Actions for Water plants" })).toBeDisabled();
  await completed.getByRole("button", { name: "Water plants", exact: true }).click();
  await expect(detail(page)).toContainText("You can change this once it is saved.");
  const title = detail(page).getByRole("textbox", { name: "Task title" });
  await expect(title).toBeDisabled();

  await context.setOffline(false);
  // The same task under the id that the server gave it.
  await expect(title).toBeEnabled();
  await expect(detail(page)).not.toContainText("You can change this once it is saved.");
  await title.fill("Watered");
  await title.press("Enter");
  await expect(completed.getByRole("button", { name: "Watered", exact: true })).toBeVisible();
});

test("what is being typed stays when the copy takes over", async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  const { promise: released, resolve: release } = Promise.withResolvers<void>();
  await page.route("**/api/sync/pull*", async (route) => {
    await released;
    await route.continue();
  });
  await openInbox(page);
  await addTasks(page, "Before");
  await quickAdd(page).fill("Half a tho");
  release();
  await hasCopy(page);
  await expect(quickAdd(page)).toBeFocused();
  await page.keyboard.type("ught");
  await page.keyboard.press("Enter");
  await expect(titlesOf(page)).toHaveText(["Half a thought", "Before"]);
});

for (const isChanged of [false, true]) {
  const what = isChanged ? "keep what another device wrote meanwhile" : "are no conflict";
  test(`notes that were begun before the copy took over ${what}`, async ({ page, context, browser, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    // Written by another device: this one would know its own.
    const other = await browser.newContext({ storageState: await context.storageState() });
    const phone = await other.newPage();
    const notesOn = (each: Page) => detail(each).getByRole("textbox", { name: "Notes" });
    await openWithCopy(phone);
    await addTasks(phone, "Shopping");
    await titleIn(phone, "Shopping").click();
    await notesOn(phone).fill("Milk");
    await notesOn(phone).blur();
    await waitForSaves(phone);

    const { promise: released, resolve: release } = Promise.withResolvers<void>();
    await page.route("**/api/sync/pull*", async (route) => {
      await released;
      await route.continue();
    });
    await openInbox(page);
    await titleIn(page, "Shopping").click();
    await expect(notesOn(page)).toHaveValue("Milk");
    if (isChanged) {
      await notesOn(phone).fill("Eggs");
      await notesOn(phone).blur();
      await waitForSaves(phone);
    }
    await other.close();

    await notesOn(page).press("End");
    // Without a pause that would save it.
    await page.keyboard.type(", ");
    release();
    while (!(await page.evaluate(() => window.daybookDevice !== undefined))) await page.keyboard.type("x");
    await page.keyboard.type("!");
    await waitForSaves(page);
    const texts = () =>
      page.evaluate(() => {
        const rows = [...(window.daybookDevice?.getView().rows.values() ?? [])];
        const of = (kind: string, field: string) => rows.filter(({ entity }) => entity === kind).map(({ fields }) => fields[field]);
        return { notes: of("task", "notes"), earlier: of("noteVersion", "text") };
      });
    await expect.poll(texts).toEqual({ notes: [expect.stringMatching(/^Milk, x*!$/)], earlier: isChanged ? ["Eggs"] : [] });
  });
}

test("the settings come from the server, and the way back does not", async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openWithCopy(page);
  await link(page, "Calendar").click();
  await expect(page).toHaveTitle("Calendar — Daybook");
  await link(page, "Settings").click();
  await expect(heading(page, "Settings")).toBeVisible();
  await expect(page).toHaveTitle("Settings — Daybook");
  await link(page, "Trash").click();
  await expect(page.getByText("Trash is empty.")).toBeVisible();
  await page.goBack();
  await expect(heading(page, "Settings")).toBeVisible();
  await expect(page).toHaveTitle("Settings — Daybook");
  await page.goBack();
  await expect(page).toHaveTitle("Calendar — Daybook");
  await expect(page).toHaveURL("/app/calendar");
});

test("a task of another browser is found without searching again", async ({ page, context, browser, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openWithCopy(page);
  await link(page, "Search").click();
  await page.getByRole("searchbox", { name: "Search tasks and notes" }).fill("bread");
  await expect(page.getByText("No tasks match “bread”.")).toBeVisible();
  const other = await browser.newContext({ storageState: await context.storageState() });
  const phone = await other.newPage();
  await openInbox(phone);
  await addTasks(phone, "Fresh bread");
  await waitForSaves(phone);
  await other.close();
  await page.evaluate(() => window.daybookDevice?.sync());
  await expect(page.getByRole("list", { name: "Search results" }).getByRole("listitem")).toHaveText([/^Fresh bread/]);
});
