import { expect, test } from "./fixtures/auth";
import {
  addTasks,
  allowSaves,
  completedTasks,
  DESKTOP,
  detail,
  failSaves,
  openInbox,
  openTasks,
  PHONE,
  quickAdd,
  SCREENS,
  titleIn,
  titlesOf,
  waitForSaves,
  HAS_COPY,
  NO_REQUEST,
} from "./fixtures/tasks";

test.beforeEach(async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openInbox(page);
  await expect(page.getByRole("main").getByText("Type a title above and press Enter to add your first task.")).toBeVisible();
});

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("adds tasks one after another, and keeps them after a reload", async ({ page }) => {
      await quickAdd(page).focus();
      for (const title of ["One", "Two", "  Three  "]) {
        await page.keyboard.type(title);
        await page.keyboard.press("Enter");
        await expect(quickAdd(page)).toBeFocused();
        await expect(quickAdd(page)).toHaveValue("");
      }
      await expect(titlesOf(page)).toHaveText(["Three", "Two", "One"]);

      await waitForSaves(page);
      await page.reload();
      await expect(titlesOf(page)).toHaveText(["Three", "Two", "One"]);
    });

    test("a long title does not make the page wider than the screen", async ({ page }) => {
      const title = "W".repeat(500);
      await addTasks(page, title);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(screen.use.viewport.width);

      await titleIn(page, title).click();
      await expect(detail(page).getByRole("textbox", { name: "Task title" })).toHaveValue(title);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(screen.use.viewport.width);
    });
  });
}

test.describe(PHONE.name, () => {
  test.use(PHONE.use);

  test("moves a task to another list from its menu", async ({ page }) => {
    const openSidebar = () => page.getByRole("button", { name: "Open navigation" }).click();
    await openSidebar();
    await page.getByRole("button", { name: "New list" }).click();
    await page.getByRole("textbox", { name: "List name" }).fill("Work");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Work" })).toBeVisible({ timeout: 20_000 });
    await addTasks(page, "Already here");
    await openSidebar();
    await page.getByRole("link", { name: "Inbox", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
    await addTasks(page, "Stays", "Goes");

    await page.getByRole("button", { name: "Actions for Goes" }).click();
    await page.getByRole("menuitem", { name: "Move to list…" }).click();
    await page.getByRole("combobox", { name: "List", exact: true }).selectOption("Work");
    await page.getByRole("button", { name: "Move", exact: true }).click();
    await expect(titlesOf(page)).toHaveText(["Stays"]);
    await expect(titleIn(page, "Stays")).toBeFocused();

    await openSidebar();
    const work = page.getByRole("link", { name: "Work", exact: true });
    await expect(work).toHaveAccessibleDescription("2 open tasks");
    await work.click();
    await expect(titlesOf(page)).toHaveText(["Goes", "Already here"]);
    await waitForSaves(page);
    await page.reload();
    await expect(titlesOf(page)).toHaveText(["Goes", "Already here"]);
  });
});

test.describe(DESKTOP.name, () => {
  test.use(DESKTOP.use);

  test("completes and reopens tasks with the keyboard, the last completed first", async ({ page }) => {
    await addTasks(page, "C", "B", "A");
    await page.getByRole("checkbox", { name: "Complete A" }).focus();
    await page.keyboard.press("Space");
    await expect(page.getByRole("checkbox", { name: "Complete B" })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByRole("checkbox", { name: "Complete C" })).toBeFocused();
    await expect(titlesOf(page)).toHaveText(["C"]);

    await page.getByRole("button", { name: "Completed (2)" }).click();
    const completed = completedTasks(page).locator("li > button:first-of-type");
    await expect(completed).toHaveText(["B", "A"]);
    await waitForSaves(page);
    await page.reload();
    await page.getByRole("button", { name: "Completed (2)" }).click();
    await expect(completed).toHaveText(["B", "A"]);

    await page.getByRole("checkbox", { name: "Reopen A" }).press("Space");
    await expect(page.getByRole("checkbox", { name: "Reopen B" })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: /^Completed/ })).toHaveCount(0);
    await expect(titlesOf(page)).toHaveText(["A", "B", "C"]);
  });
});

test("a title that is refused stays in the field, and nothing is stored", async ({ page }) => {
  const error = page.getByRole("alert").filter({ hasText: "Title must be between 1 and 500 characters." });
  for (const title of ["   ", "x".repeat(501)]) {
    await quickAdd(page).fill(title);
    await page.keyboard.press("Enter");
    await expect(error).toBeVisible();
    await expect(quickAdd(page)).toHaveValue(title);
  }
  await page.reload();
  await expect(page.getByRole("main").getByText("No tasks yet.")).toBeVisible();

  await addTasks(page, "x".repeat(500));
  await expect(error).toHaveCount(0);
});

test("a task that could not be added leaves the list, and can be tried again", async ({ page }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await addTasks(page, "Saved");
  await waitForSaves(page);
  await failSaves(page);
  await quickAdd(page).fill("Lost");
  await page.keyboard.press("Enter");
  const alert = page.getByRole("alert").filter({ hasText: "Could not add “Lost”." });
  await expect(alert).toBeVisible();
  await expect(titlesOf(page)).toHaveText(["Saved"]);

  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(alert).toBeVisible();
  await allowSaves(page);
  await alert.getByRole("button", { name: "Try again" }).click();
  await expect(titlesOf(page)).toHaveText(["Lost", "Saved"]);
  await expect(alert).toHaveCount(0);
});

test("trying again after the answer was lost does not add a second task", async ({ page }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await failSaves(page, { afterSaving: true });
  await quickAdd(page).fill("Once");
  await page.keyboard.press("Enter");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();

  await allowSaves(page);
  await retry.click();
  await expect(titlesOf(page)).toHaveText(["Once"]);
  await waitForSaves(page);
  await page.reload();
  await expect(titlesOf(page)).toHaveText(["Once"]);
});

test("a task that could not be completed or moved comes back to its place, with a message", async ({ page }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await page.getByRole("button", { name: "New list" }).click();
  await page.getByRole("textbox", { name: "List name" }).fill("Work");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Work" })).toBeVisible({ timeout: 20_000 });
  await addTasks(page, "C", "B", "A");
  await waitForSaves(page);
  await failSaves(page);

  await page.getByRole("checkbox", { name: "Complete B" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Could not complete “B”." })).toBeVisible();
  await expect(titlesOf(page)).toHaveText(["A", "B", "C"]);
  await expect(page.getByRole("button", { name: /^Completed/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Actions for A" }).click();
  await page.getByRole("menuitem", { name: "Move to list…" }).click();
  await page.getByRole("combobox", { name: "List", exact: true }).selectOption("Inbox");
  await page.getByRole("button", { name: "Move", exact: true }).click();
  const alert = page.getByRole("alert").filter({ hasText: "Could not move “A” to Inbox." });
  await expect(alert).toBeVisible();
  await expect(titlesOf(page)).toHaveText(["A", "B", "C"]);
  await alert.getByRole("button", { name: "Dismiss" }).click();
  await expect(alert).toHaveCount(0);
});

test("a task just completed shows under Completed while it is still being saved", async ({ page }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  await addTasks(page, "Slow");
  await waitForSaves(page);
  const answer = Promise.withResolvers<void>();
  await page.route(/\/app/, async (route) => {
    if (route.request().method() === "POST") await answer.promise;
    await route.continue();
  });
  await page.getByRole("checkbox", { name: "Complete Slow" }).click();
  await page.getByRole("button", { name: "Completed (1)" }).click();
  await expect(page.getByRole("checkbox", { name: "Reopen Slow" })).toBeVisible();

  answer.resolve();
  await waitForSaves(page);
  await expect(page.getByText("Loading more tasks…")).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: "Reopen Slow" })).toBeVisible();
});

test("a list page can rename its list and put it in a folder", async ({ page }) => {
  for (const [kind, name] of [["folder", "Projects"], ["list", "Work"]] as const) {
    await page.getByRole("button", { name: `New ${kind}` }).click();
    await page.getByRole("textbox", { name: kind === "list" ? "List name" : "Folder name" }).fill(name);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: `Actions for ${kind} ${name}` })).toBeVisible({ timeout: 20_000 });
  }
  await expect(page.getByRole("heading", { level: 1, name: "Work" })).toBeVisible({ timeout: 20_000 });
  await addTasks(page, "Kept");
  const menu = page.getByRole("main").getByRole("button", { name: /^Actions for this list/ });

  await menu.click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await page.getByRole("textbox", { name: "List name" }).fill("Office");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Office" })).toBeVisible();
  await expect(menu).toBeFocused();

  await menu.click();
  await page.getByRole("menuitem", { name: "Move to folder…" }).click();
  await page.getByRole("combobox", { name: "Folder" }).selectOption("Projects");
  await page.getByRole("button", { name: "Move", exact: true }).click();
  await expect(page.getByRole("list", { name: "Lists in Projects" }).getByRole("link")).toContainText(["Office"]);
  await expect(titlesOf(page)).toHaveText(["Kept"]);
});

test("a change after the session ended goes to the signed-out landing", async ({ page, context }) => {
  test.skip(HAS_COPY, "With the copy on the device it is kept there, and the status says so (sign-out.spec.ts)");
  await addTasks(page, "One");
  await waitForSaves(page);
  await context.clearCookies();
  await quickAdd(page).fill("Two");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL("/");
  await expect(openTasks(page)).toHaveCount(0);
});
