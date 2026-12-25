import { expect, test } from "@playwright/test";
test("opens offline", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error).slice(0, 300)));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text().slice(0, 300)); });
  await page.goto("/trial");
  await expect(page.getByText("Ready for offline")).toBeVisible({ timeout: 30_000 });
  await context.setOffline(true);
  for (const path of ["/trial", "/trial/lists/abc", "/trial/calendar?view=month&date=2027-03-04"]) {
    const start = Date.now();
    await page.goto(path);
    await expect(page.locator("[data-test=from]")).toHaveText("Page came from: device");
    await expect(page.locator("[data-test=path]")).toHaveText(`Address: ${path.split("?")[0]}`);
    await expect(page.locator("[data-test=count]")).toContainText("10000, read in");
    console.log(path, Date.now() - start, "ms", await page.locator("[data-test=count]").innerText(), page.url());
  }
  await page.getByRole("button", { name: "Go to a list" }).click();
  await expect(page.locator("[data-test=path]")).toHaveText("Address: /trial/lists/work");
  await page.goBack();
  await expect(page.locator("[data-test=path]")).toHaveText("Address: /trial/calendar");
  await page.getByRole("button", { name: "Open a part" }).click();
  await expect(page.locator("[data-test=lazy]")).toBeVisible();
  await page.getByRole("button", { name: "Add a task" }).click();
  await page.reload();
  await expect(page.locator("[data-test=tasks]")).toContainText("Added offline");
  expect(errors.filter((error) => error.includes("React"))).toEqual([]);
  console.log("ERRORS", JSON.stringify(errors, null, 1));
});
