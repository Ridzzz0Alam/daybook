import { describe, expect, it } from "vitest";
import {
  buildTimeZoneOptions,
  DEFAULT_SETTINGS,
  isValidTimeZone,
  parseWeekStart,
  resolveSettings,
} from "./settings";

describe("isValidTimeZone", () => {
  it.each(["UTC", "Europe/London", "Asia/Calcutta", "America/New_York"])(
    "accepts %s",
    (zone) => {
      expect(isValidTimeZone(zone)).toBe(true);
    },
  );

  it.each(["", "Not/AZone", "Europe London", "UTC+1", "+05:30", "-0300"])("rejects %j", (zone) => {
    expect(isValidTimeZone(zone)).toBe(false);
  });
});

describe("parseWeekStart", () => {
  it("accepts the three allowed numbers and form strings", () => {
    expect(parseWeekStart(0)).toBe(0);
    expect(parseWeekStart(1)).toBe(1);
    expect(parseWeekStart(6)).toBe(6);
    expect(parseWeekStart("0")).toBe(0);
    expect(parseWeekStart("1")).toBe(1);
    expect(parseWeekStart("6")).toBe(6);
  });

  it.each([2, 7, -1, "2", "Monday", "", null, undefined, {}])(
    "rejects %j",
    (value) => {
      expect(parseWeekStart(value)).toBeNull();
    },
  );
});

describe("resolveSettings", () => {
  it("returns UTC and Monday with timeZoneStored false when there is no row", () => {
    expect(resolveSettings(undefined)).toEqual({
      timeZone: "UTC",
      weekStart: 1,
      timeZoneStored: false,
    });
    expect(DEFAULT_SETTINGS).toEqual({
      timeZone: "UTC",
      weekStart: 1,
      timeZoneStored: false,
    });
  });

  it("keeps a saved week start while the time zone is still null", () => {
    expect(resolveSettings({ timeZone: null, weekStart: 6 })).toEqual({
      timeZone: "UTC",
      weekStart: 6,
      timeZoneStored: false,
    });
  });

  it("returns the stored zone as received and timeZoneStored true", () => {
    expect(resolveSettings({ timeZone: "Asia/Calcutta", weekStart: 0 })).toEqual({
      timeZone: "Asia/Calcutta",
      weekStart: 0,
      timeZoneStored: true,
    });
  });

  it("falls back to Monday when the row has an unknown week start", () => {
    expect(resolveSettings({ timeZone: "UTC", weekStart: 3 })).toEqual({
      timeZone: "UTC",
      weekStart: 1,
      timeZoneStored: true,
    });
  });
});

describe("buildTimeZoneOptions", () => {
  it("puts UTC first, removes duplicates, and sorts the rest", () => {
    expect(buildTimeZoneOptions(["Europe/Paris", "UTC", "Africa/Abidjan"])).toEqual([
      "UTC",
      "Africa/Abidjan",
      "Europe/Paris",
    ]);
  });

  it("adds valid extra zones that are not in the server list", () => {
    expect(buildTimeZoneOptions(["Europe/Paris"], ["Asia/Kolkata"])).toEqual([
      "UTC",
      "Asia/Kolkata",
      "Europe/Paris",
    ]);
  });

  it("ignores extra zones that are invalid or UTC", () => {
    expect(buildTimeZoneOptions(["Europe/Paris"], ["Not/AZone", "UTC"])).toEqual([
      "UTC",
      "Europe/Paris",
    ]);
  });
});
