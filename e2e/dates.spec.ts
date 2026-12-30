import { expect, test } from "./fixtures/auth";
import {
  BROWSER,
  chooseChangeDate,
  day,
  dueButton,
  expectDue,
  openInboxAt,
  picker,
  pickerButton,
  pickerField,
  savePicker,
} from "./fixtures/dates";
import {
  addTasks,
  allowSaves,
  completedTasks,
  detail,
  failSaves,
  openInbox,
  openTasks,
  PHONE,
  SCREENS,
  titleIn,
  waitForSaves,
} from "./fixtures/tasks";

test.use(BROWSER);
// Changes are saved one at a time, and in CI each can take over a second.
test.describe.configure({ timeout: 90_000 });

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("sets, changes and removes a date with the mouse, and brings it back", async ({ page, signedInUser }) => {
      const { width } = screen.use.viewport;
      await openInboxAt(page, signedInUser.id);
      await addTasks(page, "Send report");
      await chooseChangeDate(page, "Send report");
      await expect(day(page, "4 March 2027")).toBeFocused();
      const box = await picker(page).boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? width)).toBeLessThanOrEqual(width);
      expect(await picker(page).evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
      await pickerButton(page, "Tomorrow").click();
      await expect(pickerField(page, "Due date")).toHaveValue("2027-03-05");
      await expect(day(page, "5 March 2027")).toHaveAttribute("aria-pressed", "true");
      await savePicker(page);
      await expect(page.getByRole("button", { name: "Actions for Send report" })).toBeFocused();
      await expectDue(page, "Send report", "Tomorrow");

      // Below the title on a phone, and beside it on a wide screen. The row keeps its height.
      const row = openTasks(page).getByRole("listitem").first();
      expect((await row.boundingBox())?.height).toBe(48);
      const title = await row.getByText("Send report", { exact: true }).boundingBox();
      const date = await row.getByText("Tomorrow").boundingBox();
      if (!title || !date) throw new Error("They are not on the page");
      if (width < 640) expect(date.y).toBeGreaterThanOrEqual(title.y + title.height);
      else expect(date.x).toBeGreaterThanOrEqual(title.x + title.width);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

      await titleIn(page, "Send report").click();
      await dueButton(page).click();
      await pickerButton(page, "Next month").click();
      await day(page, "9 April 2027").click();
      await pickerButton(page, "+ Add time").click();
      await pickerField(page, "Time").fill("17:00");
      await pickerButton(page, "+ Add start").click();
      await pickerField(page, "Start date").fill("2027-04-08");
      await expect(pickerField(page, "Start time")).toHaveValue("09:00");
      await savePicker(page);
      await expect(dueButton(page)).toBeFocused();
      await expect(dueButton(page)).toHaveAccessibleName("Due, 9 Apr, 17:00");
      await expect(dueButton(page)).toHaveAccessibleDescription("Starts: 8 Apr, 09:00");
      await waitForSaves(page);
      await page.reload();
      await expect(dueButton(page)).toHaveAccessibleName("Due, 9 Apr, 17:00");

      await detail(page).getByRole("button", { name: "Remove due date" }).click();
      await expect(dueButton(page)).toHaveAccessibleName("Due, Add due date");
      await expect(dueButton(page)).toBeFocused();
      await expect(page.getByText("Removed dates.")).toBeVisible();
      await page.getByRole("button", { name: "Undo" }).click();
      await expect(dueButton(page)).toHaveAccessibleName("Due, 9 Apr, 17:00");
      await waitForSaves(page);
      await page.reload();
      await expect(dueButton(page)).toHaveAccessibleName("Due, 9 Apr, 17:00");
      await expect(dueButton(page)).toHaveAccessibleDescription("Starts: 8 Apr, 09:00");
    });
  });
}

test("does the same with the keyboard only", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await addTasks(page, "Send report");
  const menu = page.getByRole("button", { name: "Actions for Send report" });
  const press = async (...keys: string[]) => {
    for (const key of keys) await page.keyboard.press(key);
  };
  await menu.press("Enter");
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  // After "Move up" and "Move down".
  await press("ArrowDown", "ArrowDown", "Enter");
  await expect(day(page, "4 March 2027")).toBeFocused();

  await press("ArrowLeft", "ArrowUp");
  await expect(day(page, "24 February 2027")).toBeFocused();
  await press("Home");
  await expect(day(page, "22 February 2027")).toBeFocused();
  await press("End", "PageDown");
  await expect(day(page, "28 March 2027")).toBeFocused();
  await press("Shift+PageDown");
  await expect(day(page, "28 March 2028")).toBeFocused();
  await press("Shift+PageUp", "ArrowRight", "Space");
  await expect(pickerField(page, "Due date")).toHaveValue("2027-03-29");

  // The grid is one stop, and Tab goes on to the time.
  await press("Tab");
  await expect(pickerButton(page, "+ Add time")).toBeFocused();
  await press("Enter");
  await expect(pickerField(page, "Time")).toBeFocused();
  await page.keyboard.type("08:30");
  await press("Enter");
  await expect(picker(page)).toHaveCount(0, { timeout: 20_000 });
  await expect(menu).toBeFocused();
  await expectDue(page, "Send report", "29 Mar, 08:30");

  // Escape closes only the dialog, and saves nothing.
  await titleIn(page, "Send report").press("Enter");
  await dueButton(page).press("Enter");
  await expect(day(page, "29 March 2027")).toBeFocused();
  await press("ArrowRight", "Enter", "Escape");
  await expect(picker(page)).toHaveCount(0);
  await expect(dueButton(page)).toBeFocused();
  await expect(dueButton(page)).toHaveAccessibleName("Due, 29 Mar, 08:30");

  await press("Tab", "Enter");
  await expect(dueButton(page)).toHaveAccessibleName("Due, Add due date");
  await page.getByRole("button", { name: "Undo" }).press("Enter");
  await expect(dueButton(page)).toHaveAccessibleName("Due, 29 Mar, 08:30");
});

test("refuses impossible dates, keeps what was typed, and stores nothing", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await addTasks(page, "Send report");
  await chooseChangeDate(page, "Send report");
  const alert = picker(page).getByRole("alert");
  for (const text of ["2027-02-30", "2100-01-01", "soon"]) {
    await pickerField(page, "Due date").fill(text);
    await pickerButton(page, "Save").click();
    await expect(alert).toHaveText("Enter a valid date between 1970 and 2099.");
    await expect(pickerField(page, "Due date")).toHaveValue(text);
    await expect(pickerField(page, "Due date")).toBeFocused();
  }
  await pickerField(page, "Due date").fill("2027-03-10");
  await expect(alert).toHaveCount(0);
  await pickerButton(page, "+ Add start").click();
  await pickerField(page, "Start date").fill("2027-03-11");
  await pickerButton(page, "Save").click();
  await expect(alert).toHaveText("Start must be on or before the due date.");
  await expect(pickerField(page, "Start date")).toHaveValue("2027-03-11");
  await pickerButton(page, "Cancel").click();
  await expectDue(page, "Send report", "");
  await waitForSaves(page);
  await page.reload();
  await expectDue(page, "Send report", "");
});

test("says that the clocks skip a time before it is saved", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await addTasks(page, "Night train");
  await chooseChangeDate(page, "Night train");
  await pickerField(page, "Due date").fill("2027-03-28");
  await pickerButton(page, "+ Add time").click();
  await pickerField(page, "Time").fill("02:30");
  await expect(picker(page).getByRole("status")).toHaveText(
    "Clocks skip 02:30 on this day in Europe/Budapest. It will be saved as 03:30.",
  );
  await savePicker(page);
  await expectDue(page, "Night train", "28 Mar, 03:30");
});

test("a date that cannot be saved goes back, and what was typed stays", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await addTasks(page, "Send report");
  await waitForSaves(page);
  await chooseChangeDate(page, "Send report");
  await failSaves(page);
  await pickerField(page, "Due date").fill("2027-03-10");
  await pickerButton(page, "Save").click();
  await expect(picker(page).getByRole("alert")).toHaveText("Could not save date. Please try again.");
  await expect(pickerField(page, "Due date")).toHaveValue("2027-03-10");
  // The rest of the page is hidden from the accessibility tree while the dialog is open.
  await expect(page.locator("[data-task]")).not.toContainText("Due:");

  await allowSaves(page);
  await savePicker(page);
  await expectDue(page, "Send report", "10 Mar");
});

test("an “Undo” does not replace a newer date", async ({ page, context, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await addTasks(page, "Send report");
  await chooseChangeDate(page, "Send report");
  await pickerButton(page, "Today").click();
  await savePicker(page);
  await chooseChangeDate(page, "Send report");
  await pickerButton(page, "Remove").click();
  // The message stays while the pointer is on it.
  await page.getByText("Removed due date.").hover();
  await waitForSaves(page);

  const other = await context.newPage();
  await openInbox(other);
  await chooseChangeDate(other, "Send report");
  await pickerField(other, "Due date").fill("2027-05-01");
  await savePicker(other);
  // What a closed tab did not send, this one sends only a minute later.
  await waitForSaves(other);
  await other.close();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Could not undo: the task changed since.")).toBeVisible({ timeout: 20_000 });
  await expectDue(page, "Send report", "1 May");
});

test("“Today” changes at midnight in the user's zone, in a tab that stays open", async ({ page, signedInUser }) => {
  // 23:50 in Budapest.
  await openInboxAt(page, signedInUser.id, new Date("2027-03-04T22:50:00Z"));
  await addTasks(page, "All day", "Next", "Late");
  for (const [title, preset] of [
    ["All day", "Today"],
    ["Next", "Tomorrow"],
    ["Late", "Today"],
  ] as const) {
    await chooseChangeDate(page, title);
    await pickerButton(page, preset).click();
    if (title === "Late") {
      await pickerButton(page, "+ Add time").click();
      await pickerField(page, "Time").fill("23:58");
    }
    await savePicker(page);
  }
  await waitForSaves(page);
  await expectDue(page, "Late", "Today, 23:58");

  await page.clock.pauseAt(new Date("2027-03-04T22:59:30Z"));
  await expectDue(page, "Late", "Overdue · Today, 23:58");
  await expectDue(page, "All day", "Today");
  await page.clock.runFor(31_000);
  await expectDue(page, "All day", "Overdue · Yesterday");
  await expectDue(page, "Next", "Today");
  await expectDue(page, "Late", "Overdue · Yesterday, 23:58");

  // After sleep, the page only knows when the user comes back.
  await page.clock.setSystemTime(new Date("2027-03-08T09:00:00Z"));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expectDue(page, "All day", "Overdue · 4 Mar");
  await page.clock.resume();
});

test.describe(PHONE.name, () => {
  test.use(PHONE.use);

  test("cards and search results show the date, which stays when a task is completed or reopened", async ({
    page,
    signedInUser,
  }) => {
    await openInboxAt(page, signedInUser.id);
    await addTasks(page, "Send report");
    await chooseChangeDate(page, "Send report");
    await pickerField(page, "Due date").fill("2027-03-02");
    await savePicker(page);
    await expectDue(page, "Send report", "Overdue · 2 Mar");
    await page.getByRole("checkbox", { name: "Complete Send report" }).click();
    await page.getByRole("button", { name: "Completed (1)" }).click();
    await expect(completedTasks(page).getByRole("button", { name: "Send report", exact: true })).toHaveAccessibleDescription(
      "Due: 2 Mar",
    );
    await page.getByRole("checkbox", { name: "Reopen Send report" }).click();
    await expectDue(page, "Send report", "Overdue · 2 Mar");

    await page.getByRole("group", { name: "View" }).getByRole("button", { name: "Board" }).click();
    const card = page.locator("[data-board]").getByRole("listitem").filter({ hasText: "Send report" });
    await expect(card).toContainText("Due: Overdue · 2 Mar", { timeout: 20_000 });
    expect((await card.boundingBox())?.height).toBe(96);
    await chooseChangeDate(page, "Send report");
    await pickerButton(page, "Next week").click();
    await savePicker(page);
    await expect(card).toContainText("Due: 8 Mar");
    await waitForSaves(page);

    await page.getByRole("link", { name: "Search", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search tasks and notes" }).fill("report");
    const result = page.getByRole("list", { name: "Search results" }).getByRole("listitem");
    await expect(result.getByRole("button", { name: "Send report", exact: true })).toHaveAccessibleDescription(
      "Due: 8 Mar Inbox",
      { timeout: 20_000 },
    );
    expect((await result.boundingBox())?.height).toBe(64);
  });
});

test("after a change of the zone, a time moves and a day does not", async ({ page, signedInUser }) => {
  await openInboxAt(page, signedInUser.id);
  await addTasks(page, "Day", "Moment");
  for (const title of ["Day", "Moment"]) {
    await chooseChangeDate(page, title);
    await pickerField(page, "Due date").fill("2027-03-10");
    if (title === "Moment") {
      await pickerButton(page, "+ Add time").click();
      await pickerField(page, "Time").fill("17:00");
    }
    await savePicker(page);
  }
  await expectDue(page, "Moment", "10 Mar, 17:00");
  await waitForSaves(page);

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Time zone").selectOption("America/New_York");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.locator("main").getByRole("status").filter({ hasText: "Settings saved." })).toBeVisible({
    timeout: 20_000,
  });
  await page.getByRole("link", { name: "Inbox", exact: true }).click();
  await expectDue(page, "Moment", "10 Mar, 11:00");
  await expectDue(page, "Day", "10 Mar");
});
