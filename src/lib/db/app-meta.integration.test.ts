import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/test-database";
import { getAppMeta, setAppMeta } from "./app-meta";
import { appMeta } from "./schema";

const db = createTestDb();
const usedKeys: string[] = [];

function uniqueKey(): string {
  const key = `test:${randomUUID()}`;
  usedKeys.push(key);
  return key;
}

afterAll(async () => {
  if (usedKeys.length > 0) {
    await db.delete(appMeta).where(inArray(appMeta.key, usedKeys));
  }
});

describe("app_meta", () => {
  it("reads back a value it wrote", async () => {
    const key = uniqueKey();

    await setAppMeta(db, key, "hello");

    expect(await getAppMeta(db, key)).toBe("hello");
  });

  it("overwrites an existing key and moves updated_at forward", async () => {
    const key = uniqueKey();
    const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    await db.insert(appMeta).values({ key, value: "first", updatedAt: anHourAgo });

    await setAppMeta(db, key, "second");
    const [row] = await db.select().from(appMeta).where(eq(appMeta.key, key));

    expect(row.value).toBe("second");
    expect(row.updatedAt.getTime()).toBeGreaterThan(anHourAgo.getTime());
  });

  it("returns undefined for a key that does not exist", async () => {
    expect(await getAppMeta(db, uniqueKey())).toBeUndefined();
  });
});
