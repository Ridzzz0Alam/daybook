import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { currentMinute, subscribeToMinutes } from "./clock";

const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
const browserWindow = new EventTarget();
let stop: () => void;
const listener = vi.fn();

function show(visibilityState: "visible" | "hidden") {
  page.visibilityState = visibilityState;
  page.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-03-04T22:58:30Z") });
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", browserWindow);
  page.visibilityState = "visible";
  listener.mockReset();
  stop = subscribeToMinutes(listener);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("says every full minute, once", () => {
  expect(new Date(currentMinute()).toISOString()).toBe("2027-03-04T22:58:00.000Z");
  vi.advanceTimersByTime(29_999);
  expect(listener).not.toHaveBeenCalled();

  vi.advanceTimersByTime(1);
  expect(listener).toHaveBeenCalledOnce();
  expect(new Date(currentMinute()).toISOString()).toBe("2027-03-04T22:59:00.000Z");
  vi.advanceTimersByTime(60_000);
  expect(listener).toHaveBeenCalledTimes(2);
});

it("rests while the page is hidden, and says at once when it shows again", () => {
  show("hidden");
  listener.mockReset();
  vi.advanceTimersByTime(3 * 60 * 60_000);
  expect(listener).not.toHaveBeenCalled();

  show("visible");
  expect(listener).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(60_000);
  expect(listener).toHaveBeenCalledTimes(2);
});

it("says at once when the window gets the focus, as after sleep", () => {
  browserWindow.dispatchEvent(new Event("focus"));
  expect(listener).toHaveBeenCalledOnce();
});

it("shares one timer, and stops it with the last listener", () => {
  const other = vi.fn();
  const stopOther = subscribeToMinutes(other);
  expect(vi.getTimerCount()).toBe(1);

  stop();
  vi.advanceTimersByTime(60_000);
  expect(listener).not.toHaveBeenCalled();
  expect(other).toHaveBeenCalledOnce();

  stopOther();
  expect(vi.getTimerCount()).toBe(0);
});
