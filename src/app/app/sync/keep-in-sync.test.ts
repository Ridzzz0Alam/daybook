import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Device } from "./device";
import { keepInSync } from "./keep-in-sync";

const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
const browserWindow = new EventTarget();
let stop: () => void;
let status: string;
let syncedAt: number;
const sync = vi.fn(async () => {
  if (status === "ready") syncedAt = Date.now();
});

const show = (visibilityState: "visible" | "hidden") => {
  page.visibilityState = visibilityState;
  page.dispatchEvent(new Event("visibilitychange"));
};
const seconds = (count: number) => vi.advanceTimersByTimeAsync(count * 1000);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", browserWindow);
  vi.stubGlobal("reportError", vi.fn());
  page.visibilityState = "visible";
  status = "ready";
  syncedAt = 0;
  const device = { sync, getView: () => ({ status }), isFresh: (ms: number) => Date.now() - syncedAt < ms };
  stop = keepInSync(device as unknown as Device);
  await seconds(0);
  sync.mockClear();
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("asks every minute while the page is visible, and at once when it is shown again", async () => {
  await seconds(60);
  expect(sync).toHaveBeenCalledOnce();
  show("hidden");
  await seconds(60 * 60);
  expect(sync).toHaveBeenCalledOnce();
  show("visible");
  expect(sync).toHaveBeenCalledTimes(2);
  await seconds(60);
  expect(sync).toHaveBeenCalledTimes(3);
});

it.each([31, 45, 59])("never lets more than a minute pass, also after a change was sent %i seconds after the last time", async (after) => {
  await seconds(after);
  // A change, or another window, has just synced.
  syncedAt = Date.now();
  await seconds(60);
  expect(sync).toHaveBeenCalled();
});

it("asks at once when there is a connection again, and sooner than in a minute after a failure", async () => {
  await seconds(40);
  status = "unreachable";
  browserWindow.dispatchEvent(new Event("online"));
  expect(sync).toHaveBeenCalledOnce();
  await seconds(5);
  expect(sync).toHaveBeenCalledTimes(2);
  await seconds(10);
  expect(sync).toHaveBeenCalledTimes(3);
});

it.each(["closed", "update_needed"])("does not go on by itself if the page has to be loaded again: %s", async (now) => {
  status = now;
  await seconds(60);
  sync.mockClear();
  await seconds(60 * 60);
  expect(sync).not.toHaveBeenCalled();
});
