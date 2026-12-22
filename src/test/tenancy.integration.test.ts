import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { userSettings } from "@/modules/settings/db/schema";
import { createTestUsers, deleteTestUsers } from "./auth";
import { checkIsolation, describeIsolation, type IsolationCase, type IsolationUsers } from "./tenancy";
import { createTestDb } from "./test-database";

// Sample services on `user_settings`, written only to test the helper. The settings service itself is T7.
const db = createTestDb();

async function readSettings(userId: string) {
  return db.select().from(userSettings).where(eq(userSettings.userId, userId));
}

const scoped = {
  getSettings: async (userId: string) => {
    const [row] = await db
      .select({ timeZone: userSettings.timeZone, weekStart: userSettings.weekStart })
      .from(userSettings)
      .where(eq(userSettings.userId, userId));
    return row ?? { timeZone: null, weekStart: 1 };
  },
  renameTimeZone: async (userId: string, from: string, to: string) => {
    await db
      .update(userSettings)
      .set({ timeZone: to })
      .where(and(eq(userSettings.userId, userId), eq(userSettings.timeZone, from)));
  },
};

// The same functions with the `userId` filter forgotten.
const unscoped = {
  findByTimeZone: async (_userId: string, timeZone: string) =>
    db.select().from(userSettings).where(eq(userSettings.timeZone, timeZone)),
  renameTimeZone: async (_userId: string, from: string, to: string) => {
    await db.update(userSettings).set({ timeZone: to }).where(eq(userSettings.timeZone, from));
  },
};

/** A case whose owner gets a settings row with a unique time zone; `call` may use that marker. */
function settingsCase<Fn>(call: (fn: Fn, otherUserId: string, marker: string) => Promise<unknown>): IsolationCase<Fn> {
  const marker = `Test/${randomUUID()}`;
  return {
    seed: async (ownerId) => {
      await db.insert(userSettings).values({ userId: ownerId, timeZone: marker, weekStart: 6 });
      return { markers: [marker] };
    },
    call: (fn, otherUserId) => call(fn, otherUserId, marker),
    snapshot: readSettings,
  };
}

async function withTwoUsers(run: (users: IsolationUsers) => Promise<void>): Promise<void> {
  const users = await createTestUsers(2);
  try {
    const [owner, other] = users;
    if (!owner || !other) throw new Error("expected two users");
    await run({ ownerId: owner.id, otherUserId: other.id });
  } finally {
    await deleteTestUsers(users.map((user) => user.id));
  }
}

describe("checkIsolation", () => {
  it("passes a scoped read", async () => {
    await withTwoUsers(async (users) => {
      const testCase = settingsCase<typeof scoped.getSettings>((fn, otherUserId) => fn(otherUserId));
      await expect(checkIsolation(scoped.getSettings, testCase, users)).resolves.toBeUndefined();
    });
  });

  it("passes a scoped write aimed at the owner's data", async () => {
    await withTwoUsers(async (users) => {
      const testCase = settingsCase<typeof scoped.renameTimeZone>((fn, otherUserId, marker) =>
        fn(otherUserId, marker, "UTC"),
      );
      await expect(checkIsolation(scoped.renameTimeZone, testCase, users)).resolves.toBeUndefined();
    });
  });

  it("fails a read that forgets the userId filter", async () => {
    await withTwoUsers(async (users) => {
      const testCase = settingsCase<typeof unscoped.findByTimeZone>((fn, otherUserId, marker) =>
        fn(otherUserId, marker),
      );
      await expect(checkIsolation(unscoped.findByTimeZone, testCase, users)).rejects.toThrow(
        "returned the owner's data",
      );
    });
  });

  it("fails a write that forgets the userId filter", async () => {
    await withTwoUsers(async (users) => {
      const testCase = settingsCase<typeof unscoped.renameTimeZone>((fn, otherUserId, marker) =>
        fn(otherUserId, marker, "UTC"),
      );
      await expect(checkIsolation(unscoped.renameTimeZone, testCase, users)).rejects.toThrow(
        "changed the owner's data",
      );
    });
  });

  it.each([{ markers: [] }, { markers: [""] }])("fails a case whose seed returns $markers", async ({ markers }) => {
    const testCase: IsolationCase<typeof scoped.getSettings> = {
      seed: async () => ({ markers }),
      call: (fn, otherUserId) => fn(otherUserId),
      snapshot: async () => [],
    };
    const users = { ownerId: randomUUID(), otherUserId: randomUUID() };
    await expect(checkIsolation(scoped.getSettings, testCase, users)).rejects.toThrow("seed() must return");
  });

  it("fails a case whose markers are not in the owner's data", async () => {
    await withTwoUsers(async (users) => {
      const testCase: IsolationCase<typeof scoped.getSettings> = {
        seed: async () => ({ markers: ["never-written"] }),
        call: (fn, otherUserId) => fn(otherUserId),
        snapshot: readSettings,
      };
      await expect(checkIsolation(scoped.getSettings, testCase, users)).rejects.toThrow("checks nothing");
    });
  });
});

// How a service uses the helper (T7 does this for `src/modules/settings`).
describeIsolation(scoped, {
  getSettings: settingsCase((fn, otherUserId) => fn(otherUserId)),
  renameTimeZone: settingsCase((fn, otherUserId, marker) => fn(otherUserId, marker, "UTC")),
});
