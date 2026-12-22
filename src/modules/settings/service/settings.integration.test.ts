import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestUsers, deleteTestUsers } from "@/test/auth";
import { describeIsolation } from "@/test/tenancy";
import { createTestDb } from "@/test/test-database";
import { userSettings } from "../db/schema";
import * as settingsService from "./settings";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));

import { getDb } from "@/lib/db/client";

const { getSettings, saveDetectedTimeZone, updateSettings } = settingsService;
const db = createTestDb();
const trackedUserIds: string[] = [];

beforeEach(() => {
  vi.mocked(getDb).mockReturnValue(db);
});

afterEach(async () => {
  if (trackedUserIds.length > 0) {
    await deleteTestUsers(trackedUserIds.splice(0));
  }
});

async function newUser(): Promise<{ id: string; email: string }> {
  const [user] = await createTestUsers(1);
  if (!user) throw new Error("createTestUsers(1) returned no user");
  trackedUserIds.push(user.id);
  return { id: user.id, email: user.email };
}

async function storedRow(userId: string) {
  const [row] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId));
  return row;
}

describe("getSettings", () => {
  it("returns UTC, Monday and timeZoneStored false when there is no row", async () => {
    const user = await newUser();

    expect(await getSettings(user.id)).toEqual({
      timeZone: "UTC",
      weekStart: 1,
      timeZoneStored: false,
    });
  });

  it("keeps a saved week start while the time zone is null", async () => {
    const user = await newUser();
    await db.insert(userSettings).values({ userId: user.id, weekStart: 6 });

    expect(await getSettings(user.id)).toEqual({
      timeZone: "UTC",
      weekStart: 6,
      timeZoneStored: false,
    });
  });

  it("returns the stored zone as received with timeZoneStored true", async () => {
    const user = await newUser();
    await db
      .insert(userSettings)
      .values({ userId: user.id, timeZone: "Asia/Calcutta", weekStart: 0 });

    expect(await getSettings(user.id)).toEqual({
      timeZone: "Asia/Calcutta",
      weekStart: 0,
      timeZoneStored: true,
    });
  });
});

describe("saveDetectedTimeZone", () => {
  it("saves the first detected zone and never replaces it", async () => {
    const user = await newUser();

    expect(await saveDetectedTimeZone(user.id, "Europe/London")).toEqual({ ok: true });
    expect(await getSettings(user.id)).toEqual({
      timeZone: "Europe/London",
      weekStart: 1,
      timeZoneStored: true,
    });

    expect(await saveDetectedTimeZone(user.id, "Asia/Tokyo")).toEqual({ ok: true });
    expect(await getSettings(user.id)).toEqual({
      timeZone: "Europe/London",
      weekStart: 1,
      timeZoneStored: true,
    });
  });

  it("rejects an invalid zone and stores nothing", async () => {
    const user = await newUser();

    expect(await saveDetectedTimeZone(user.id, "Not/AZone")).toEqual({
      ok: false,
      error: "invalid_time_zone",
    });
    expect(await storedRow(user.id)).toBeUndefined();
  });

  it("keeps one valid zone when two tabs save at once", async () => {
    const user = await newUser();

    const results = await Promise.all([
      saveDetectedTimeZone(user.id, "Asia/Tokyo"),
      saveDetectedTimeZone(user.id, "Europe/Paris"),
    ]);

    expect(results).toEqual([{ ok: true }, { ok: true }]);
    const settings = await getSettings(user.id);
    expect(["Asia/Tokyo", "Europe/Paris"]).toContain(settings.timeZone);
    expect(settings.timeZoneStored).toBe(true);
  });
});

describe("updateSettings", () => {
  it("creates a row with the chosen zone and week start", async () => {
    const user = await newUser();

    const result = await updateSettings(user.id, {
      timeZone: "Europe/Paris",
      weekStart: "6",
    });

    expect(result).toEqual({
      ok: true,
      settings: { timeZone: "Europe/Paris", weekStart: 6, timeZoneStored: true },
    });
    expect(await getSettings(user.id)).toEqual({
      timeZone: "Europe/Paris",
      weekStart: 6,
      timeZoneStored: true,
    });
  });

  it("updates an existing row", async () => {
    const user = await newUser();
    await db
      .insert(userSettings)
      .values({ userId: user.id, timeZone: "Europe/London", weekStart: 1 });

    const result = await updateSettings(user.id, {
      timeZone: "America/New_York",
      weekStart: 0,
    });

    expect(result).toEqual({
      ok: true,
      settings: { timeZone: "America/New_York", weekStart: 0, timeZoneStored: true },
    });
    expect(await getSettings(user.id)).toEqual({
      timeZone: "America/New_York",
      weekStart: 0,
      timeZoneStored: true,
    });
  });

  it("rejects an invalid time zone and week start and stores nothing", async () => {
    const user = await newUser();

    expect(
      await updateSettings(user.id, { timeZone: "Not/AZone", weekStart: "5" }),
    ).toEqual({
      ok: false,
      fieldErrors: { timeZone: "invalid", weekStart: "invalid" },
    });
    expect(await storedRow(user.id)).toBeUndefined();
  });

  it("rejects only the invalid field", async () => {
    const user = await newUser();

    expect(
      await updateSettings(user.id, { timeZone: "Europe/Paris", weekStart: "2" }),
    ).toEqual({
      ok: false,
      fieldErrors: { weekStart: "invalid" },
    });
    expect(
      await updateSettings(user.id, { timeZone: "", weekStart: "1" }),
    ).toEqual({
      ok: false,
      fieldErrors: { timeZone: "invalid" },
    });
    expect(await storedRow(user.id)).toBeUndefined();
  });

  it("rejects missing input and stores nothing", async () => {
    const user = await newUser();

    expect(await updateSettings(user.id, null)).toEqual({
      ok: false,
      fieldErrors: { timeZone: "invalid", weekStart: "invalid" },
    });
    expect(
      await updateSettings(user.id, { timeZone: "Europe/Paris" }),
    ).toEqual({
      ok: false,
      fieldErrors: { weekStart: "invalid" },
    });
    expect(await storedRow(user.id)).toBeUndefined();
  });
});

// The whole module, so a new export without a case fails here.
describeIsolation(settingsService, {
  getSettings: {
    seed: async (ownerId) => {
      const marker = `Test/${randomUUID()}`;
      await db.insert(userSettings).values({ userId: ownerId, timeZone: marker, weekStart: 6 });
      return { markers: [marker] };
    },
    call: (fn, otherUserId) => fn(otherUserId),
    snapshot: storedRow,
  },
  updateSettings: {
    seed: async (ownerId) => {
      const marker = `Test/${randomUUID()}`;
      await db.insert(userSettings).values({ userId: ownerId, timeZone: marker, weekStart: 0 });
      return { markers: [marker] };
    },
    call: (fn, otherUserId) =>
      fn(otherUserId, { timeZone: "Europe/Paris", weekStart: "6" }),
    snapshot: storedRow,
  },
  saveDetectedTimeZone: {
    seed: async (ownerId) => {
      await db.insert(userSettings).values({ userId: ownerId });
      return { markers: [ownerId] };
    },
    call: (fn, otherUserId) => fn(otherUserId, "Asia/Tokyo"),
    snapshot: storedRow,
  },
});
