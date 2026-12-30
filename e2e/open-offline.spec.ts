import type { Page } from "@playwright/test";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { expect as baseExpect, test } from "./fixtures/auth";
import { viewButton } from "./fixtures/board";
import { appWithUpdates } from "./fixtures/next-version";
import { addTasks, detail, openInbox, PHONE, titleIn, titlesOf, waitForSaves } from "./fixtures/tasks";

// Opening Daybook without a connection (005-T5b): the service worker, the frame, and what the frame draws from the device.

const expect = baseExpect.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });
test.use({ serviceWorkers: "allow" });

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name, exact: true });
const link = (page: Page, name: string | RegExp) => page.getByRole("navigation").getByRole("link", { name });

/** The copy is there, and so are the files of the app. */
async function openForOffline(page: Page) {
  await openInbox(page);
  await expect.poll(() => page.evaluate(() => window.daybookDevice !== undefined)).toBe(true);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe("activated");
}

/** Errors of the page itself. Without a connection the browser also reports each request that fails. */
function errorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  return errors;
}

test.describe("with the copy", () => {
  test("opens offline at every kind of address, and what is written there is saved later", async ({ page, context, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    const errors = errorsOf(page);
    await openForOffline(page);
    await expect(page.locator("link[rel=icon]")).toHaveAttribute("href", "/icons/icon-32.png");
    expect((await page.request.get("/icons/icon-32.png")).headers()["content-type"]).toBe("image/png");
    await addTasks(page, "Milk");
    await page.getByRole("button", { name: "New list" }).click();
    await page.getByRole("textbox", { name: "List name" }).fill("Work");
    await page.keyboard.press("Enter");
    await expect(heading(page, "Work")).toBeVisible();
    await addTasks(page, "Report");
    const list = new URL(page.url()).pathname;
    await titleIn(page, "Report").click();
    const openTask = new URL(page.url());
    await detail(page).getByRole("combobox", { name: "Add tag" }).fill("office");
    await page.keyboard.press("Enter");
    await link(page, "#office").click();
    await expect(heading(page, "#office")).toBeVisible();
    const tag = new URL(page.url()).pathname;
    await page.goto(list);
    await viewButton(page, "Board").click();
    await expect(viewButton(page, "Board")).toHaveAttribute("aria-pressed", "true");
    await waitForSaves(page);
    await context.setOffline(true);

    await page.goto(openTask.pathname + openTask.search);
    await expect(detail(page).getByRole("textbox", { name: "Task title" })).toHaveValue("Report");
    await expect(viewButton(page, "Board")).toHaveAttribute("aria-pressed", "true");
    await page.goto(tag);
    await expect(page.getByRole("list", { name: "Tasks with this tag" }).getByRole("listitem")).toHaveText([/^Report/]);
    for (const view of ["week", "three-days", "day", "agenda", "timeline"]) {
      await page.goto(`/app/calendar?view=${view}&date=2030-03-04`);
      await expect(page.getByRole("heading", { level: 1, name: /Mar.* 2030/ })).toBeVisible();
    }
    await page.goto(list);
    await viewButton(page, "List").click();

    await page.goto("/app");
    await expect(titlesOf(page)).toHaveText(["Milk"]);
    await expect(page).toHaveTitle("Inbox — Daybook");
    await expect(page.getByRole("button", { name: /^Sync status: offline/i }).first()).toBeAttached();
    await page.goto(list);
    await expect(heading(page, "Work")).toBeVisible();
    await expect(titlesOf(page)).toHaveText(["Report"]);
    await expect(link(page, "Work")).toHaveAttribute("aria-current", "page");
    await page.goto("/app/calendar?view=month&date=2030-03-04");
    await expect(heading(page, "March 2030")).toBeVisible();
    await page.goto("/app/search");
    await page.getByRole("searchbox", { name: "Search tasks and notes" }).fill("rep");
    await expect(page.getByRole("list", { name: "Search results" }).getByRole("listitem")).toHaveText([/^Report/]);
    await page.goto("/app/trash");
    await expect(heading(page, "Trash")).toBeVisible();
    await page.goto("/app/settings");
    await expect(page.getByRole("button", { name: "Save settings" })).toHaveAccessibleDescription("Needs a connection.");
    await expect(page.getByRole("heading", { name: "Install Daybook" })).toBeVisible();
    await page.goto("/app/lists/0193a000-0000-7000-8000-000000000001");
    await expect(heading(page, "This list is no longer available.")).toBeVisible();
    await expect(page.getByText("It may be new. Try again when you are online.")).toBeVisible();
    await page.goto("/");
    await expect(page).toHaveURL("/app");

    await link(page, "Work").click();
    await expect(heading(page, "Work")).toBeVisible();
    await page.goBack();
    await expect(heading(page, "Inbox")).toBeVisible();
    await addTasks(page, "Bread");
    await page.reload();
    await expect(titlesOf(page)).toHaveText(["Bread", "Milk"]);
    expect(errors).toEqual([]);

    await context.setOffline(false);
    await expect.poll(() => page.evaluate(() => window.daybookDevice?.getView().waiting.length)).toBe(0);
    await page.reload();
    await expect(titlesOf(page)).toHaveText(["Bread", "Milk"]);
  });

  test("a page that was opened offline can do what only the server can, once it is back", async ({ page, context, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    const errors = errorsOf(page);
    await openForOffline(page);
    await addTasks(page, "Old", "Kept");
    await waitForSaves(page);
    await context.setOffline(true);
    await page.goto("/app/settings");
    await expect(page.getByRole("combobox", { name: "Time zone" })).toBeVisible();
    await context.setOffline(false);
    await page.getByRole("combobox", { name: "Time zone" }).selectOption("Asia/Tokyo");
    await page.getByRole("radio", { name: "Sunday" }).check();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByText("Settings saved.")).toBeVisible();
    // The dates in the frame follow.
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("daybook-profile") ?? "{}").timeZone)).toBe("Asia/Tokyo");

    await link(page, "Inbox").click();
    await titleIn(page, "Old").hover();
    await page.getByRole("button", { name: "Actions for Old" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await link(page, "Trash").click();
    await page.getByRole("button", { name: "Delete for good Old" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete for good" }).click();
    await expect(page.getByText("Trash is empty.").first()).toBeVisible();

    // The settings come from the server now, with a new page.
    await link(page, "Settings").click();
    await expect(page.getByRole("combobox", { name: "Time zone" })).toHaveValue("Asia/Tokyo");
    await expect(page.getByRole("radio", { name: "Sunday" })).toBeChecked();
    await link(page, "Inbox").click();
    await expect(titlesOf(page)).toHaveText(["Kept"]);
    expect(errors).toEqual([]);
  });

  test("a server that does not answer counts as offline, but a slow page is not cut off", async ({ page, context, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    await openForOffline(page);
    await addTasks(page, "Milk");
    await waitForSaves(page);
    await context.route("**/app", () => {});
    await page.goto("/app");
    await expect(titlesOf(page)).toHaveText(["Milk"]);
    await context.unroute("**/app");
  });

  test("offline without a copy says what to do", async ({ page, context, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    await openForOffline(page);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL("/");
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
    await context.setOffline(true);
    for (const path of ["/", "/app", "/app/calendar"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
    }
    await context.setOffline(false);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  });

  test("an interrupted sign-out shows nothing offline, and ends the session later", async ({ page, context, signedInUser }) => {
    await openForOffline(page);
    await addTasks(page, "Secret");
    await waitForSaves(page);
    await page.evaluate((id) => localStorage.setItem("daybook-leaving", JSON.stringify({ [id]: "ending" })), signedInUser.id);
    await context.setOffline(true);
    for (let again = 0; again < 2; again++) {
      await page.goto("/app");
      await expect(page.getByRole("heading", { name: "You are offline" })).toBeVisible();
      await expect(page.getByText("Secret")).toHaveCount(0);
    }
    await expect.poll(() => page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
    await context.setOffline(false);
    await page.goto("/app");
    await expect(page).toHaveURL("/");
    await page.goto("/app");
    await expect(page).toHaveURL("/");
  });

  test("a session that ended while offline keeps the tasks, and the redirect of the server arrives", async ({ page, context, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    await openForOffline(page);
    await addTasks(page, "Milk");
    await waitForSaves(page);
    await context.setOffline(true);
    await page.goto("/app");
    await addTasks(page, "Bread");
    await context.clearCookies();
    await context.setOffline(false);
    await expect(page.getByRole("button", { name: /^Sync status/ }).filter({ visible: true })).toHaveText("Sign in to save");
    await expect(titlesOf(page)).toHaveText(["Bread", "Milk"]);
    await page.goto("/app");
    await expect(page).toHaveURL("/");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  });

  test("somebody who has just signed in never sees the tasks of the user before, also without a copy of their own", async ({ page, context, authHelpers, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    await openForOffline(page);
    await addTasks(page, "Secret");
    await waitForSaves(page);
    const [other] = await createTestUsers(1, authHelpers);
    if (!other) throw new Error("There is no second user");
    try {
      await context.clearCookies();
      await context.addCookies(await authHelpers.getCookies({ userId: other.id }));
      // Their first download does not get through.
      await page.route("**/api/sync/pull*", (route) => route.abort());
      await openInbox(page);
      await expect(page.getByText("No tasks yet.")).toBeVisible();
      await context.setOffline(true);
      await page.goto("/app");
      await expect(heading(page, "You are offline")).toBeVisible();
      await expect(page.getByText("Secret")).toHaveCount(0);
      await context.setOffline(false);
      await page.unrouteAll({ behavior: "wait" });
    } finally {
      await expect(() => deleteTestUsers([other.id], authHelpers)).toPass({ timeout: 10_000 });
    }
  });

  test("coming back from a sign-in without a connection does not open the tasks of the user before", async ({ page, context, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    await openForOffline(page);
    await addTasks(page, "Secret");
    await waitForSaves(page);
    await context.clearCookies();
    await page.goto("/");
    const signIn = page.getByRole("button", { name: "Continue with Google" });
    const isKnown = () => page.evaluate(() => localStorage.getItem("daybook-profile") !== null);

    // One that does not begin changes nothing: they may only have lost the connection.
    await page.route("**/api/auth/sign-in/social", (route) => route.abort());
    await signIn.click();
    await expect(page.getByRole("alert").filter({ hasText: "Could not start Google sign-in." })).toBeVisible();
    expect(await isKnown()).toBe(true);

    await page.unrouteAll({ behavior: "wait" });
    await page.route("**/api/auth/sign-in/social", async (route) => {
      await context.setOffline(true);
      await route.fulfill({ json: { url: "/app", redirect: true } });
    });
    await signIn.click();
    await expect(heading(page, "You are offline")).toBeVisible();
    await expect(page.getByText("Secret")).toHaveCount(0);
    expect(await isKnown()).toBe(false);
    await context.setOffline(false);
  });

  test("a new version leaves the files of an open page and the waiting changes alone", async ({ page, context, signedInUser }) => {
    expect(signedInUser.id).toBeTruthy();
    const app = await appWithUpdates();
    const cacheNames = (each: Page) => each.evaluate(async () => (await caches.keys()).sort());
    const open = async (each: Page) => {
      await each.goto(`${app.origin}/app`);
      await expect.poll(() => each.evaluate(() => window.daybookDevice !== undefined && navigator.serviceWorker.controller?.state)).toBe("activated");
    };
    await open(page);
    const old = await cacheNames(page);
    expect(old).toHaveLength(1);
    await context.setOffline(true);
    await addTasks(page, "Waits");
    await context.setOffline(false);

    app.release("next-build");
    // Nothing is installing and the next build has all its files. Just after the connection is back, the first try can fail.
    const state = () =>
      page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        const cache = (await caches.has("daybook-files-next-build")) ? await caches.open("daybook-files-next-build") : null;
        const files = (await cache?.keys())?.length ?? 0;
        if (files === 0 && !registration?.installing) await registration?.update().catch(() => {});
        return `${registration?.installing ? "installing" : "ready"}, ${!cache ? "no store" : files > 50 ? "all files" : "a part"}`;
      });
    await expect.poll(state).toBe("installing, a part");
    // The older worker is asked for a page meanwhile.
    await page.reload();
    await expect.poll(state).toBe("ready, all files");
    expect(await cacheNames(page)).toEqual([...old, "daybook-files-next-build"].sort());
    await context.setOffline(true);
    const second = await context.newPage();
    await second.goto(`${app.origin}/app`);
    await expect(titlesOf(second)).toHaveText(["Waits"]);
    expect(await cacheNames(second)).toEqual([...old, "daybook-files-next-build"].sort());

    // No page of the older build is open any more, so the next visit removes its files.
    await page.close();
    await second.close();
    const third = await context.newPage();
    await third.goto(`${app.origin}/app`);
    await expect(titlesOf(third)).toHaveText(["Waits"]);
    await expect.poll(() => cacheNames(third)).toEqual(["daybook-files-next-build"]);
    await app.close();
  });

  test.describe("360px", () => {
    test.use(PHONE.use);
    test("fits a phone, and a task can be changed", async ({ page, context, signedInUser }) => {
      expect(signedInUser.id).toBeTruthy();
      await openForOffline(page);
      await addTasks(page, "Milk");
      await waitForSaves(page);
      await context.setOffline(true);
      await page.goto("/app");
      await titleIn(page, "Milk").click();
      await detail(page).getByRole("textbox", { name: "Notes" }).fill("2 litres");
      await expect(detail(page).getByText("Saved.", { exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
      // The address has the open task.
      await page.reload();
      await expect(detail(page).getByRole("textbox", { name: "Notes" })).toHaveValue("2 litres");
    });
  });
});
