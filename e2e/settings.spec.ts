import { eq } from "drizzle-orm";
import { createDb, type Db } from "@/lib/db/client";
import { parseEnv } from "@/lib/env";
import { sessions } from "@/modules/auth/db/schema";
import { userSettings } from "@/modules/settings/db/schema";
import { expect, test } from "./fixtures/auth";

let appDb: Db | undefined;

function getAppDb(): Db {
  appDb ??= createDb(parseEnv(process.env).DATABASE_URL);
  return appDb;
}

async function readStoredSettings(userId: string) {
  const [row] = await getAppDb()
    .select({ timeZone: userSettings.timeZone, weekStart: userSettings.weekStart })
    .from(userSettings)
    .where(eq(userSettings.userId, userId));
  return row;
}

test.describe("time zone detection (browser zone Asia/Tokyo)", () => {
  test.use({ timezoneId: "Asia/Tokyo" });

  test("saves the browser time zone on the first signed-in load", async ({
    page,
    signedInUser,
  }) => {
    await page.goto("/app");
    await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();

    await expect.poll(async () => (await readStoredSettings(signedInUser.id))?.timeZone).toBe(
      "Asia/Tokyo",
    );
  });

  test("does not replace a stored time zone", async ({ page, signedInUser }) => {
    await getAppDb()
      .insert(userSettings)
      .values({ userId: signedInUser.id, timeZone: "Europe/London", weekStart: 1 });

    await page.goto("/app");
    await expect(page.getByRole("heading", { level: 1, name: "Inbox" })).toBeVisible();
    await page.goto("/app/settings");

    await expect(page.getByLabel("Time zone")).toHaveValue("Europe/London");
    expect((await readStoredSettings(signedInUser.id))?.timeZone).toBe("Europe/London");
  });
});

test.describe("settings page (browser zone Europe/Paris)", () => {
  test.use({ timezoneId: "Europe/Paris" });

  test("is linked from the sidebar and marked active there", async ({ page, signedInUser }) => {
    await page.goto("/app");
    await page.getByRole("link", { name: "Settings" }).click();

    await expect(page).toHaveURL("/app/settings");
    await expect(page).toHaveTitle("Settings — Daybook");
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("link", { name: "Inbox" })).not.toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(signedInUser.id).toBeTruthy();
  });

  test("is marked active when its link is pressed before the page is ready", async ({ page, signedInUser }) => {
    // Presses the link as soon as React listens to it, while other parts of the page still wait for React.
    await page.addInitScript(() => {
      const timer = setInterval(() => {
        const link = document.querySelector<HTMLAnchorElement>('a[href="/app/settings"]');
        if (!link || !Object.keys(link).some((key) => key.startsWith("__reactProps"))) return;
        clearInterval(timer);
        link.click();
      }, 0);
    });
    await page.goto("/app");
    await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Settings" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("link", { name: "Inbox" })).not.toHaveAttribute("aria-current", "page");
    expect(signedInUser.id).toBeTruthy();
  });

  test("pre-selects the browser time zone and offers the shortcut", async ({
    page,
    signedInUser,
  }) => {
    await page.goto("/app/settings");

    const select = page.getByLabel("Time zone");
    await expect(select).toHaveValue("Europe/Paris");
    await expect(page.getByText("Used for due dates, calendars, and reminders.")).toBeVisible();

    await select.selectOption("UTC");
    const shortcut = page.getByRole("button", { name: "Use browser time zone (Europe/Paris)" });
    await expect(shortcut).toBeVisible();
    await shortcut.click();

    await expect(select).toHaveValue("Europe/Paris");
    await expect(shortcut).toHaveCount(0);
    expect(signedInUser.id).toBeTruthy();
  });

  test("saves time zone and week start and keeps them after reload", async ({
    page,
    signedInUser,
  }) => {
    await page.goto("/app/settings");
    const select = page.getByLabel("Time zone");
    await expect(select).toHaveValue("Europe/Paris");

    await select.selectOption("Europe/London");
    await page.getByRole("radio", { name: "Sunday" }).check();
    await page.getByRole("button", { name: "Save settings" }).click();

    await expect(page.locator("main").getByRole("status")).toHaveText("Settings saved.");
    const saved = { timeZone: "Europe/London", weekStart: 0 };
    expect(await readStoredSettings(signedInUser.id)).toEqual(saved);

    // React resets a form after its action. The fields must still show, and save again, what was chosen.
    await expect(select).toHaveValue("Europe/London");
    await expect(page.getByRole("radio", { name: "Sunday" })).toBeChecked();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.getByRole("button", { name: "Save settings" })).not.toHaveAttribute("aria-busy");
    await expect(page.locator("main").getByRole("status")).toHaveText("Settings saved.");
    expect(await readStoredSettings(signedInUser.id)).toEqual(saved);

    await page.reload();
    await expect(page.getByLabel("Time zone")).toHaveValue("Europe/London");
    await expect(page.getByRole("radio", { name: "Sunday" })).toBeChecked();
  });

  test("clears the saved status after leaving and returning", async ({ page, signedInUser }) => {
    await page.goto("/app/settings");
    await page.getByRole("radio", { name: "Saturday" }).check();
    await page.getByRole("button", { name: "Save settings" }).click();
    await expect(page.locator("main").getByRole("status")).toHaveText("Settings saved.");

    await page.getByRole("link", { name: "Inbox" }).click();
    await expect(page).toHaveURL("/app");
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL("/app/settings");
    await expect(page.locator("main").getByRole("status")).toHaveText("");

    expect(signedInUser.id).toBeTruthy();
  });

  test("saving after the session ended goes to the signed-out landing", async ({
    page,
    signedInUser,
  }) => {
    // Nothing else may ask the server once the session is gone: that would go to the landing before the click.
    await getAppDb().insert(userSettings).values({ userId: signedInUser.id, timeZone: "Europe/Paris", weekStart: 1 });
    await page.goto("/app/settings");
    await expect(page.getByLabel("Time zone")).toHaveValue("Europe/Paris");
    await page.waitForLoadState("networkidle");
    await getAppDb().delete(sessions).where(eq(sessions.userId, signedInUser.id));

    await page.getByRole("button", { name: "Save settings" }).click();

    await expect(page).toHaveURL("/");
    await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  });

  test("a failed save shows the error and keeps the chosen values", async ({ page, signedInUser }) => {
    await page.goto("/app/settings");
    const select = page.getByLabel("Time zone");
    await expect(select).toHaveValue("Europe/Paris");
    await select.selectOption("Europe/London");
    await page.route("**/app/settings", (route) =>
      route.request().method() === "POST" ? route.fulfill({ status: 500, body: "" }) : route.continue(),
    );

    await page.getByRole("button", { name: "Save settings" }).click();

    await expect(page.locator("main").getByRole("alert")).toHaveText(
      "Could not save your settings. Please try again.",
    );
    await expect(select).toHaveValue("Europe/London");
    expect(signedInUser.id).toBeTruthy();
  });

  test("shows a validation error for an invalid time zone and stores nothing", async ({
    page,
    signedInUser,
  }) => {
    await page.goto("/app/settings");
    const select = page.getByLabel("Time zone");
    await expect(select).toHaveValue("Europe/Paris");

    await select.evaluate((element) => {
      const invalidOption = document.createElement("option");
      invalidOption.value = "Not/AZone";
      invalidOption.textContent = "Not/AZone";
      element.append(invalidOption);
      (element as HTMLSelectElement).value = "Not/AZone";
      element.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await page.getByRole("button", { name: "Save settings" }).click();

    await expect(page.locator("#time-zone-error")).toHaveText("Choose a valid IANA time zone.");
    await expect(select).toHaveAttribute("aria-invalid", "true");
    await expect.poll(async () => (await readStoredSettings(signedInUser.id))?.timeZone).not.toBe(
      "Not/AZone",
    );
  });
});
