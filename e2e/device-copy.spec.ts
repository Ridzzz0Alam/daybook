import { type BrowserContext, chromium, type Page } from "@playwright/test";
import { expect, test } from "./fixtures/auth";
import { HAS_COPY } from "./fixtures/tasks";

// The copy on the device itself. `offline.spec.ts` is about the screens that show it.

test.skip(!HAS_COPY, "The app was built without it");

async function openApp(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto("http://localhost:3000/app");
  await expect.poll(() => page.evaluate(() => window.daybookDevice?.getView().isComplete)).toBe(true);
  return page;
}

const addTask = (page: Page, title: string) =>
  page.evaluate(async (text) => {
    const device = window.daybookDevice;
    const inbox = [...(device?.getView().rows.values() ?? [])].find((row) => row.entity === "list" && row.fields.isInbox);
    const place = { listId: inbox?.id, parentId: null, columnId: null, position: "a0" };
    // A UUIDv7, as the app makes them.
    const entityId = crypto.randomUUID().replace(/^(.{14})4/, "$17");
    await device?.add({ entity: "task", entityId, fields: { title: text, ...place }, basedOn: null });
  }, title);

const contents = (page: Page) =>
  page.evaluate(() => {
    const view = window.daybookDevice?.getView();
    const titles = [...(view?.rows.values() ?? [])].flatMap((row) => (row.entity === "task" ? [String(row.fields.title)] : []));
    return { titles: titles.sort(), waiting: view?.waiting.length };
  });

test("two browsers get each other's changes, also those made offline", async ({ signedInUser, context, browser }) => {
  expect(signedInUser.id).toBeTruthy();
  const other = await browser.newContext({ storageState: await context.storageState() });
  const [laptop, phone] = [await openApp(context), await openApp(other)];
  await context.setOffline(true);
  await addTask(laptop, "From the laptop");
  await addTask(phone, "From the phone");
  await expect.poll(() => contents(phone)).toEqual({ titles: ["From the phone"], waiting: 0 });
  expect(await contents(laptop)).toEqual({ titles: [], waiting: 1 });

  await context.setOffline(false);
  const both = { titles: ["From the laptop", "From the phone"], waiting: 0 };
  await expect.poll(() => contents(laptop)).toEqual(both);
  await phone.evaluate(() => window.daybookDevice?.sync());
  expect(await contents(phone)).toEqual(both);
  await other.close();
});

test("two tabs show the same and send a change once", async ({ signedInUser, context }) => {
  expect(signedInUser.id).toBeTruthy();
  const [left, right] = [await openApp(context), await openApp(context)];
  const sent: string[] = [];
  context.on("request", (request) => {
    if (!request.url().endsWith("/api/sync/push")) return;
    sent.push(...(request.postDataJSON() as { changes: { id: string }[] }).changes.map((change) => change.id));
  });
  await Promise.all([addTask(left, "a"), addTask(right, "b"), addTask(left, "c")]);
  for (const page of [left, right]) await expect.poll(() => contents(page)).toEqual({ titles: ["a", "b", "c"], waiting: 0 });
  expect(sent).toHaveLength(3);
  expect(new Set(sent).size).toBe(3);
});

test("a waiting change survives closing the browser", async ({ signedInUser, context }, testInfo) => {
  expect(signedInUser.id).toBeTruthy();
  const folder = testInfo.outputPath("browser");
  const { cookies } = await context.storageState();
  const first = await chromium.launchPersistentContext(folder);
  await first.addCookies(cookies);
  const page = await openApp(first);
  await first.setOffline(true);
  await addTask(page, "Made offline");
  await first.close();

  const second = await chromium.launchPersistentContext(folder);
  // A session cookie may be gone with the browser.
  await second.addCookies(cookies);
  await expect.poll(async () => contents(second.pages()[1] ?? (await openApp(second)))).toEqual({ titles: ["Made offline"], waiting: 0 });
  await second.close();
});
