import { beforeEach, describe, expect, it, vi } from "vitest";
import { dropOtherProfile, dropProfile, type Profile, readProfile, saveProfile, subscribeToProfile } from "./profile";

const profile: Profile = { userId: "user-1", timeZone: "Europe/Budapest", weekStart: 1, timeZoneStored: true, locale: "en-GB" };
let stored: Map<string, string>;

beforeEach(() => {
  stored = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
});

describe("the last user of this device", () => {
  it("is kept, with the same object until something changes, and tells who listens", () => {
    const listener = vi.fn();
    const stop = subscribeToProfile(listener);
    saveProfile(profile);
    expect(listener).toHaveBeenCalledOnce();
    expect(readProfile()).toEqual(profile);
    expect(readProfile()).toBe(readProfile());
    saveProfile({ ...profile, weekStart: 0 });
    expect(readProfile()?.weekStart).toBe(0);
    stop();
  });

  it("is only forgotten for the user who signs out", () => {
    saveProfile(profile);
    dropProfile("user-2");
    expect(readProfile()).toEqual(profile);
    dropProfile("user-1");
    expect(readProfile()).toBeNull();
  });

  it("is forgotten when somebody else signs in, also before their copy is there", () => {
    saveProfile(profile);
    dropOtherProfile("user-1");
    expect(readProfile()).toEqual(profile);
    dropOtherProfile("user-2");
    expect(readProfile()).toBeNull();
  });

  it("is nobody if what is stored is not what this version writes", () => {
    for (const text of ["", "{", "null", "[]", JSON.stringify({ ...profile, timeZone: "Mars/Base" }), JSON.stringify({ ...profile, weekStart: 3 }), JSON.stringify({ ...profile, userId: 1 })]) {
      stored.set("daybook-profile", text);
      expect(readProfile(), text).toBeNull();
    }
  });
});
