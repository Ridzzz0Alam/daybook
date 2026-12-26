import type { Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { createDb } from "@/lib/db/client";
import { parseEnv } from "@/lib/env";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { tags } from "@/modules/tags/db/schema";
import { tasks, taskTags } from "@/modules/tasks/db/schema";
import { expect as baseExpect, test } from "./fixtures/auth";
import {
  addTasks,
  allowSaves,
  detail,
  failSaves,
  openInbox,
  openTasks,
  SCREENS,
  seedInbox,
  titleIn,
  waitForSaves,
  HAS_COPY,
  NO_REQUEST,
} from "./fixtures/tasks";

// Changes are saved one at a time. In CI, far from the database, each takes over a second.
const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const tagLinks = (page: Page) => page.getByRole("list", { name: "Tags", exact: true }).getByRole("link");
const taggedTasks = (page: Page) => page.getByRole("list", { name: "Tasks with this tag" });
const taggedTitles = (page: Page) => taggedTasks(page).locator("li > button:first-of-type");
const addTag = (page: Page) => detail(page).getByRole("combobox", { name: "Add tag" });
const option = (page: Page, name: string) => page.getByRole("option", { name, exact: true });
/** The tags of the open task. */
const pills = (page: Page) => detail(page).getByRole("list", { name: "Tags of this task" }).getByRole("listitem");
const nameField = (page: Page) => page.getByRole("textbox", { name: "Tag name" });

async function openSidebar(page: Page) {
  const button = page.getByRole("button", { name: "Open navigation" });
  if (await button.isVisible()) await button.click();
}

async function closeSidebar(page: Page) {
  const button = page.getByRole("button", { name: "Close navigation" });
  if (await button.isVisible()) await button.click();
}

async function goTo(page: Page, link: string) {
  await openSidebar(page);
  await page.getByRole("link", { name: link, exact: true }).click();
  await expect(heading(page, link)).toBeVisible();
}

async function choose(page: Page, menu: string, action: string) {
  await page.getByRole("button", { name: menu, exact: true }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

const closeDetail = (page: Page) => detail(page).getByRole("button", { name: "Close task details" }).click();

test.beforeEach(async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await openInbox(page);
});

// Deleting the test's user while a change is still being saved can deadlock.
test.afterEach(({ page }) => waitForSaves(page));

for (const screen of SCREENS) {
  test.describe(screen.name, () => {
    test.use(screen.use);

    test("tags tasks with the keyboard, opens the tag, and deletes it", async ({ page }) => {
      await addTasks(page, "Buy paint", "Call the plumber");
      await titleIn(page, "Buy paint").click();
      // A new tag, with a # that is not part of the name.
      await addTag(page).fill("#home");
      await expect(option(page, "Create tag “#home”")).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("Enter");
      await expect(pills(page)).toHaveText(["#home"]);
      await expect(addTag(page)).toBeFocused();
      await expect(addTag(page)).toHaveValue("");
      await closeDetail(page);
      await expect(openTasks(page).getByRole("listitem").filter({ hasText: "Buy paint" })).toContainText("Tags: #home");

      // The same tag on the other task, from the list.
      await titleIn(page, "Call the plumber").click();
      await addTag(page).press("ArrowDown");
      await expect(option(page, "#home")).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("Escape");
      await expect(option(page, "#home")).toHaveCount(0);
      await expect(detail(page)).toBeVisible();
      await addTag(page).fill("HOM");
      await page.keyboard.press("Enter");
      await expect(pills(page)).toHaveText(["#home"]);
      await closeDetail(page);
      await waitForSaves(page);

      await goTo(page, "#home");
      await expect(page).toHaveTitle("#home — Daybook");
      await expect(taggedTitles(page)).toHaveText(["Buy paint", "Call the plumber"].reverse());
      await expect(taggedTasks(page).getByRole("listitem").first()).toContainText("List: Inbox");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(screen.use.viewport.width);

      const question = page.getByRole("dialog", { name: "Delete tag “#home”?" });
      await choose(page, "Actions for this tag, home", "Delete tag");
      await expect(question.getByRole("button", { name: "Cancel" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(question).toHaveCount(0);
      await choose(page, "Actions for this tag, home", "Delete tag");
      await question.getByRole("button", { name: "Delete tag" }).click();
      await expect(heading(page, "Inbox")).toBeVisible();
      await expect(openTasks(page).getByRole("listitem")).toHaveCount(2);
      await expect(openTasks(page).getByText("#home")).toHaveCount(0);
      await openSidebar(page);
      await expect(page.getByRole("button", { name: "New tag" })).toBeVisible();
      await expect(tagLinks(page)).toHaveCount(0);
      await closeSidebar(page);
    });

    test("keeps long tags, a priority and the title of a task inside its row", async ({ page, signedInUser }) => {
      await addTasks(page, "A task with a title that is much longer than its row");
      await waitForSaves(page);
      const db = createDb(parseEnv(process.env).DATABASE_URL);
      const userId = signedInUser.id;
      const [task] = await db.update(tasks).set({ priority: 2 }).where(eq(tasks.userId, userId)).returning();
      if (!task) throw new Error("expected a task");
      const rows = ["a", "b", "c", "d"].map((name) => ({ id: uuidv7(), userId, name: `${name}-long-name-of-a-tag` }));
      await db.insert(tags).values(rows);
      await db.insert(taskTags).values(rows.map(({ id }) => ({ userId, taskId: task.id, tagId: id })));
      await db.insert(tasks).values(
        [null, new Date()].map((completedAt, index) => ({
          id: uuidv7(),
          userId,
          listId: task.listId,
          parentId: task.id,
          title: `Step ${index}`,
          position: `a${index}`,
          completedAt,
        })),
      );

      const fits = async (list: ReturnType<typeof openTasks>) => {
        await expect(list.getByRole("listitem")).toContainText("Priority: Medium");
        expect(await list.locator("..").evaluate((box) => box.scrollWidth - box.clientWidth)).toBe(0);
        expect((await list.locator("li > button").first().boundingBox())?.width).toBeGreaterThanOrEqual(60);
      };
      await page.reload();
      await fits(openTasks(page));
      await goTo(page, "#a-long-name-of-a-tag");
      await fits(taggedTasks(page));
    });
  });
}

test("adds and renames tags in the sidebar, and refuses a name that is taken or wrong", async ({ page }) => {
  const newTag = page.getByRole("button", { name: "New tag" });
  for (const name of ["work", "#Errands"]) {
    await newTag.click();
    await nameField(page).fill(name);
    await page.keyboard.press("Enter");
    await expect(nameField(page)).toHaveCount(0);
    await expect(newTag).toBeFocused();
  }
  await expect(tagLinks(page)).toHaveText(["#Errands", "#work"]);

  await newTag.click();
  for (const [name, message] of [
    ["WORK", "A tag with that name already exists."],
    ["#", "Tag name must be between 1 and 50 characters."],
    ["x".repeat(51), "Tag name must be between 1 and 50 characters."],
  ] as const) {
    await nameField(page).fill(name);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
    await expect(nameField(page)).toHaveValue(name);
  }
  await page.keyboard.press("Escape");
  await expect(newTag).toBeFocused();

  await goTo(page, "#work");
  await expect(page.getByText("No tasks with #work.")).toBeVisible();
  await choose(page, "Actions for this tag, work", "Rename tag");
  await nameField(page).fill("Work");
  await page.keyboard.press("Enter");
  await expect(heading(page, "#Work")).toBeVisible();
  await choose(page, "Actions for tag Errands", "Delete tag");
  await page.getByRole("dialog").getByRole("button", { name: "Delete tag" }).click();
  await expect(tagLinks(page)).toHaveText(["#Work"]);
  await expect(heading(page, "#Work")).toBeVisible();
  await expect(newTag).toBeFocused();
});

test("shows completed tasks and subtasks on a tag page, and changes them there", async ({ page }) => {
  await addTasks(page, "Plan trip");
  await titleIn(page, "Plan trip").click();
  const subtaskField = detail(page).getByRole("textbox", { name: "Add a subtask" });
  await subtaskField.fill("Book hotel");
  await subtaskField.press("Enter");
  await addTag(page).fill("travel");
  await page.keyboard.press("Enter");
  await expect(pills(page)).toHaveText(["#travel"]);
  await detail(page).getByRole("button", { name: "Book hotel", exact: true }).click();
  await expect(detail(page).getByRole("textbox", { name: "Task title" })).toHaveValue("Book hotel");
  await addTag(page).click();
  await option(page, "#travel").click();
  await expect(pills(page)).toHaveText(["#travel"]);
  await closeDetail(page);
  await waitForSaves(page);

  await goTo(page, "#travel");
  await expect(taggedTitles(page)).toHaveText(["Book hotel", "Plan trip"]);
  await expect(taggedTasks(page).getByRole("listitem").first()).toContainText("Subtask");
  await page.getByRole("checkbox", { name: "Complete Plan trip" }).click();
  await expect(page.getByRole("checkbox", { name: "Reopen Book hotel" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Reopen Plan trip" })).toBeFocused();

  // Without the tag it leaves the page, but not the task itself.
  await taggedTasks(page).getByRole("button", { name: "Book hotel", exact: true }).click();
  await detail(page).getByRole("button", { name: "Remove tag travel" }).click();
  await expect(taggedTitles(page)).toHaveText(["Plan trip"]);
  await expect(addTag(page)).toBeFocused();
  await closeDetail(page);
  await choose(page, "Actions for Plan trip", "Delete");
  await expect(page.getByText("No tasks with #travel.")).toBeVisible();
  await expect(heading(page, "#travel")).toBeFocused();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(taggedTitles(page)).toHaveText(["Plan trip"]);
  await waitForSaves(page);
  await page.reload();
  await expect(taggedTitles(page)).toHaveText(["Plan trip"]);
});

test("takes a tag back off when it could not be saved, and says so", async ({ page, signedInUser }) => {
  test.skip(HAS_COPY, NO_REQUEST);
  const db = createDb(parseEnv(process.env).DATABASE_URL);
  await db.insert(tags).values({ id: uuidv7(), userId: signedInUser.id, name: "home" });
  await page.reload();
  await addTasks(page, "Buy paint");
  await titleIn(page, "Buy paint").click();
  await waitForSaves(page);

  await failSaves(page);
  await addTag(page).fill("home");
  await page.keyboard.press("Enter");
  await expect(detail(page).getByRole("alert").filter({ hasText: "Could not add #home. Please try again." })).toBeVisible();
  await expect(pills(page)).toHaveCount(0);

  // A new tag that could not be made keeps what was typed.
  await addTag(page).fill("garden");
  await page.keyboard.press("Enter");
  await expect(detail(page).getByText("Could not save change. Please try again.")).toBeVisible();
  await expect(addTag(page)).toHaveValue("garden");
  await allowSaves(page);
  await page.keyboard.press("Enter");
  await expect(pills(page)).toHaveText(["#garden"]);
});

test("loads the rest of a tag with many tasks while scrolling", async ({ page, signedInUser }) => {
  const userId = signedInUser.id;
  await expect(page.getByRole("main").getByText("No tasks yet.")).toBeVisible();
  await seedInbox(userId, { open: 150, completed: 10 });
  const db = createDb(parseEnv(process.env).DATABASE_URL);
  const tagId = uuidv7();
  await db.insert(tags).values({ id: tagId, userId, name: "many" });
  const rows = await db.select({ taskId: tasks.id }).from(tasks).where(eq(tasks.userId, userId));
  await db.insert(taskTags).values(rows.map(({ taskId }) => ({ userId, taskId, tagId })));

  await page.goto(`/app/tags/${tagId}`);
  await expect(taggedTitles(page).first()).toHaveText("Task 160");
  await expect(taggedTasks(page).getByRole("listitem").first()).toHaveAttribute("aria-setsize", "160");
  const last = taggedTasks(page).getByRole("button", { name: "Task 1", exact: true });
  await expect(async () => {
    await taggedTasks(page).evaluate((list) => list.parentElement?.scrollTo(0, list.scrollHeight));
    await expect(last).toBeVisible({ timeout: 500 });
  }).toPass();
  expect(await taggedTasks(page).getByRole("listitem").count()).toBeLessThan(200);
});

test("says so when a tag is not there", async ({ page }) => {
  await page.goto(`/app/tags/${uuidv7()}`);
  await expect(heading(page, "This tag is no longer available.")).toBeVisible();
  await expect(page).toHaveTitle("Tag — Daybook");
});
