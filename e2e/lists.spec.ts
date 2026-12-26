import type { Page } from "@playwright/test";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { expect, test } from "./fixtures/auth";
import { HAS_COPY, TABS_AGREE, NO_REQUEST } from "./fixtures/tasks";

const row = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const actionsOf = (page: Page, kind: "list" | "folder", name: string) =>
  page.getByRole("button", { name: `Actions for ${kind} ${name}`, exact: true });

/** The names in one part of the sidebar, in order. */
const namesIn = (page: Page, label: string) => page.getByRole("list", { name: label }).getByRole("link");

async function choose(page: Page, kind: "list" | "folder", name: string, action: string) {
  await actionsOf(page, kind, name).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

/** Saving and then loading the page can take over 5 seconds, when the server has just started. */
const expectListOpen = (page: Page, name: string) =>
  expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible({ timeout: 20_000 });

async function add(page: Page, kind: "list" | "folder", name: string) {
  await page.getByRole("button", { name: `New ${kind}` }).click();
  await page.getByLabel(kind === "list" ? "List name" : "Folder name").fill(name);
  await page.keyboard.press("Enter");
  if (kind === "list") await expectListOpen(page, name);
  else await expect(actionsOf(page, kind, name)).toBeVisible();
}

test.beforeEach(async ({ page, signedInUser }) => {
  expect(signedInUser.id).toBeTruthy();
  await page.goto("/app");
});

test("adds, opens, renames and orders lists, and keeps them after a reload", async ({ page }) => {
  for (const name of ["Home", "Work", "Garden"]) await add(page, "list", name);
  await expect(row(page, "Garden")).toHaveAttribute("aria-current", "page");
  await row(page, "Work").click();
  await expect(page.getByRole("heading", { level: 1, name: "Work" })).toBeVisible();
  await expect(page).toHaveTitle("Work — Daybook");
  await expect(row(page, "Work")).toHaveAttribute("aria-current", "page");

  await choose(page, "list", "Work", "Rename");
  await page.getByLabel("List name").fill("  Office ");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Office" })).toBeVisible();

  await choose(page, "list", "Garden", "Move up");
  await expect(namesIn(page, "Lists in no folder")).toHaveText(["Home", "Garden", "Office"]);
  await choose(page, "list", "Home", "Move down");
  await expect(namesIn(page, "Lists in no folder")).toHaveText(["Garden", "Home", "Office"]);

  await page.reload();
  await expect(namesIn(page, "Lists in no folder")).toHaveText(["Garden", "Home", "Office"]);
});

test("puts lists in folders, and keeps them when their folder is deleted", async ({ page }) => {
  await add(page, "folder", "Projects");
  await add(page, "folder", "Family");
  await add(page, "list", "Roadmap");

  await choose(page, "list", "Roadmap", "Move to folder…");
  await page.getByLabel("Folder", { exact: true }).selectOption("Projects");
  await page.getByRole("button", { name: "Move", exact: true }).click();
  await expect(namesIn(page, "Lists in Projects")).toHaveText(["Roadmap"]);

  await choose(page, "folder", "Projects", "New list in folder");
  await page.getByLabel("List name").fill("Hiring");
  await page.keyboard.press("Enter");
  await expect(namesIn(page, "Lists in Projects")).toHaveText(["Roadmap", "Hiring"]);

  await page.getByRole("button", { name: "Projects", exact: true }).click();
  await expect(row(page, "Roadmap")).toHaveCount(0);

  await choose(page, "folder", "Family", "Move up");
  await expect(page.getByRole("button", { name: /^Actions for folder/ }).first()).toHaveAccessibleName(
    "Actions for folder Family",
  );

  await choose(page, "folder", "Projects", "Delete folder");
  const dialog = page.getByRole("dialog", { name: "Delete folder “Projects”?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await dialog.getByRole("button", { name: "Delete folder" }).click();
  await expect(namesIn(page, "Lists in no folder")).toHaveText(["Roadmap", "Hiring"]);
  await expect(actionsOf(page, "folder", "Projects")).toHaveCount(0);
});

for (const screen of [
  { name: "360px, dark", size: { width: 360, height: 740 }, colorScheme: "dark" },
  { name: "1280px, light", size: { width: 1280, height: 800 }, colorScheme: "light" },
] as const) {
  test.describe(screen.name, () => {
    test.use({ viewport: screen.size, colorScheme: screen.colorScheme });

    test("every action works with the keyboard only, and the focus is never lost", async ({ page }) => {
      const small = screen.size.width < 1024;
      const press = (...keys: string[]) => keys.reduce((done, key) => done.then(() => page.keyboard.press(key)), Promise.resolve());
      const menuItem = async (kind: "list" | "folder", name: string, item: string) => {
        await expect(actionsOf(page, kind, name)).toBeFocused();
        await press("Enter");
        await expect(page.getByRole("menuitem").first()).toBeFocused();
        while ((await page.locator(":focus").textContent()) !== item) await press("ArrowDown");
        await press("Enter");
      };
      const openDrawer = async () => {
        if (!small) return;
        await page.getByRole("button", { name: "Open navigation" }).focus();
        await press("Enter");
        await expect(page.getByRole("button", { name: "Close navigation" })).toBeFocused();
      };
      // Adding a list opens it, and the focus goes to its page. The drawer would cover that, so it closes.
      const expectOpened = async (name: string) => {
        await expectListOpen(page, name);
        if (small) await expect(page.getByRole("button", { name: "Close navigation" })).toHaveCount(0);
        await expect(page.getByRole("main")).toBeFocused();
      };
      await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
      await openDrawer();
      if (small) {
        // Nothing behind the drawer takes the focus, the skip link included.
        await press("Shift+Tab");
        await expect(page.getByRole("link", { name: "Skip to main content", includeHidden: true })).not.toBeFocused();
      }

      // Every control is reached with Tab, in the order of the page.
      await expect(page.getByRole("button", { name: "New folder" })).toBeVisible();
      const newFolder = page.getByRole("button", { name: "New folder" });
      await page.getByRole("button", { name: "New list" }).focus();
      await press("Tab");
      await expect(newFolder).toBeFocused();
      await press("Enter");
      await page.keyboard.type("Projects");
      await press("Enter");
      await expect(newFolder).toBeFocused();

      await press("Tab", "Tab");
      await menuItem("folder", "Projects", "New list in folder");
      await page.keyboard.type("One");
      await press("Enter");
      await expectOpened("One");
      await openDrawer();
      await actionsOf(page, "folder", "Projects").focus();
      await menuItem("folder", "Projects", "New list in folder");
      await page.keyboard.type("Two");
      await press("Enter");
      await expectOpened("Two");
      await openDrawer();
      await actionsOf(page, "folder", "Projects").focus();

      await press("Tab", "Tab");
      await menuItem("list", "One", "Move down");
      await expect(namesIn(page, "Lists in Projects")).toHaveText(["Two", "One"]);
      await menuItem("list", "One", "Rename");
      await page.keyboard.type("First");
      await press("Enter");
      await menuItem("list", "First", "Move to folder…");
      await expect(page.getByRole("dialog", { name: "Move “First”" }).getByRole("button", { name: "Cancel" })).toBeFocused();
      await press("Shift+Tab", "ArrowUp", "Tab", "Tab", "Enter");
      await expect(namesIn(page, "Lists in no folder")).toHaveText(["First"]);
      await expect(actionsOf(page, "list", "First")).toBeFocused();

      await actionsOf(page, "folder", "Projects").focus();
      await menuItem("folder", "Projects", "Delete folder");
      await press("Escape");
      await expect(actionsOf(page, "folder", "Projects")).toBeFocused();
      await menuItem("folder", "Projects", "Delete folder");
      await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
      await press("Tab", "Enter");
      await expect(newFolder).toBeFocused();
      await expect(namesIn(page, "Lists in no folder")).toHaveText(["Two", "First"]);

      // Escape closes one layer at a time.
      await actionsOf(page, "list", "First").focus();
      await press("Enter");
      await expect(page.getByRole("menu")).toBeVisible();
      await press("Escape");
      await expect(page.getByRole("menu")).toHaveCount(0);
      await expect(actionsOf(page, "list", "First")).toBeFocused();
      if (small) {
        await press("Escape");
        await expect(page.getByRole("button", { name: "Open navigation" })).toBeFocused();
        await expect(row(page, "First")).toHaveCount(0);
      }
    });

    test("a long name does not make the page wider than the screen", async ({ page }) => {
      const small = screen.size.width < 1024;
      const name = "W".repeat(100);
      if (small) await page.getByRole("button", { name: "Open navigation" }).click();
      await add(page, "list", name);
      if (small) await page.getByRole("button", { name: "Open navigation" }).click();
      await row(page, name).click();
      // Following a link closes the drawer, which would cover the page.
      if (small) await expect(page.getByRole("button", { name: "Close navigation" })).toHaveCount(0);
      await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(screen.size.width);
    });
  });
}

test("Escape right after opening a menu, before the focus is in it, does not close the drawer too", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  await add(page, "folder", "Projects");
  // In one go, because the browser moves the focus only after this code has run.
  await actionsOf(page, "folder", "Projects").evaluate((button: HTMLButtonElement) => {
    button.click();
    button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  await expect(page.getByRole("menuitem").first()).toBeFocused();
  // The role goes at once when the drawer closes; its content stays visible until it has moved away.
  await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
});

test("a name that is refused, or cannot be saved, stays in the field", async ({ page }) => {
  await page.getByRole("button", { name: "New list" }).click();
  const field = page.getByLabel("List name");
  const alert = page.getByRole("navigation", { name: "Lists" }).getByRole("alert");

  await field.fill("x".repeat(101));
  await page.keyboard.press("Enter");
  await expect(alert).toHaveText("Name must be between 1 and 100 characters.");
  await expect(field).toHaveValue("x".repeat(101));

  await field.fill("Home");
  if (!HAS_COPY) {
    await page.route("**/app", (route) =>
      route.request().method() === "POST" ? route.fulfill({ status: 500, body: "" }) : route.continue(),
    );
    await page.keyboard.press("Enter");
    await expect(alert).toHaveText("Could not save change. Please try again.");
    await expect(field).toHaveValue("Home");
    await page.unroute("**/app");
  }
  await page.keyboard.press("Enter");
  await expect(row(page, "Home")).toBeVisible();
  await expect(alert).toHaveCount(0);
});

for (const kind of ["list", "folder"] as const) {
  test(`trying again after the answer was lost does not add a second ${kind}`, async ({ page }) => {
    test.skip(HAS_COPY, NO_REQUEST);
    // The server saves it, but the browser never hears that.
    await page.route("**/app", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await route.fetch();
      await route.fulfill({ status: 500, body: "" });
    });
    await page.getByRole("button", { name: `New ${kind}` }).click();
    await page.getByLabel(kind === "list" ? "List name" : "Folder name").fill("Home");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("navigation", { name: "Lists" }).getByRole("alert")).toBeVisible();

    await page.unroute("**/app");
    await page.keyboard.press("Enter");
    await expect(actionsOf(page, kind, "Home").first()).toBeVisible();
    await page.reload();
    await expect(actionsOf(page, kind, "Home")).toHaveCount(1);
  });
}

test("a change to something removed in another tab says so and updates the sidebar", async ({ page, context }) => {
  test.skip(HAS_COPY, TABS_AGREE);
  await add(page, "folder", "Old");
  const other = await context.newPage();
  await other.goto("/app");
  await choose(other, "folder", "Old", "Delete folder");
  await other.getByRole("button", { name: "Delete folder" }).click();
  await expect(actionsOf(other, "folder", "Old")).toHaveCount(0);

  await choose(page, "folder", "Old", "Rename");
  await page.getByLabel("Folder name").fill("New");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("alert").filter({ hasText: "This is no longer available." })).toBeVisible();
  await expect(actionsOf(page, "folder", "Old")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New list" })).toBeFocused();
});

test("an unknown list offers the way back, and the Inbox has one address", async ({ page }) => {
  await page.goto(`/app/lists/${uuidv7()}`);
  await expect(page.getByRole("heading", { level: 1, name: "This list is no longer available." })).toBeVisible();

  await page.getByRole("link", { name: "Go to your Inbox" }).click();
  await expect(page).toHaveURL("/app");
});

test("a change after the session ended goes to the signed-out landing", async ({ page, context }) => {
  test.skip(HAS_COPY, "The device keeps the change, and the state of the sync says so (005-T5)");
  await page.getByRole("button", { name: "New list" }).click();
  await page.getByLabel("List name").fill("Home");
  await context.clearCookies();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL("/");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
});
