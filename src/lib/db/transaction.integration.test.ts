import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/test-database";
import { getAppMeta, setAppMeta } from "./app-meta";
import { appMeta } from "./schema";

const db = createTestDb();
const keys = Array.from({ length: 4 }, () => `test-transaction-${randomUUID()}`);

afterAll(async () => {
  await db.delete(appMeta).where(inArray(appMeta.key, keys));
});

describe("transactions", () => {
  it("leave nothing behind when they throw", async () => {
    const [first, second] = keys;

    const failing = db.transaction(async (tx) => {
      await setAppMeta(tx, first, "a");
      await setAppMeta(tx, second, "b");
      expect(await getAppMeta(tx, first)).toBe("a");
      throw new Error("halfway");
    });

    await expect(failing).rejects.toThrow("halfway");
    expect(await getAppMeta(db, first)).toBeUndefined();
    expect(await getAppMeta(db, second)).toBeUndefined();
  });

  it("save every write when they finish", async () => {
    const [, , first, second] = keys;

    await db.transaction(async (tx) => {
      await setAppMeta(tx, first, "a");
      await setAppMeta(tx, second, "b");
    });

    expect(await getAppMeta(db, first)).toBe("a");
    expect(await getAppMeta(db, second)).toBe("b");
  });
});
