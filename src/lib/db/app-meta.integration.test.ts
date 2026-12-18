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
  await db.delete(appMeta).where(inArray(appMeta.key, usedKeys));
});

describe("app_meta", () => {
  it("reads back a value it wrote", async () => {
    const key = uniqueKey();

    await setAppMeta(db, key, "hello");

    expect(await getAppMeta(db, key)).toBe("hello");
  });

  it("overwrites an existing key and moves updated_at forward", async () => {
    const key = uniqueKey();
    await setAppMeta(db, key, "first");
    const [before] = await db.select().from(appMeta).where(eq(appMeta.key, key));

    await setAppMeta(db, key, "second");
    const [after] = await db.select().from(appMeta).where(eq(appMeta.key, key));

    expect(after.value).toBe("second");
    expect(after.updatedAt.getTime()).toBeGreaterThan(before.updatedAt.getTime());
  });

  it("returns undefined for a key that does not exist", async () => {
    expect(await getAppMeta(db, uniqueKey())).toBeUndefined();
  });
});
