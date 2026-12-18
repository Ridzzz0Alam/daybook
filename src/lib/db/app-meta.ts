import { eq, sql } from "drizzle-orm";
import type { Db } from "./client";
import { appMeta } from "./schema";

// app_meta has no owner, so these queries are the documented exception to userId scoping.

export async function getAppMeta(db: Db, key: string): Promise<string | undefined> {
  const rows = await db.select({ value: appMeta.value }).from(appMeta).where(eq(appMeta.key, key));
  return rows[0]?.value;
}

export async function setAppMeta(db: Db, key: string, value: string): Promise<void> {
  await db
    .insert(appMeta)
    .values({ key, value })
    .onConflictDoUpdate({ target: appMeta.key, set: { value, updatedAt: sql`now()` } });
}
