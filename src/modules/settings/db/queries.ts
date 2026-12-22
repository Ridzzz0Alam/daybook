import { eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/lib/db/client";
import type { SettingsRow, WeekStart } from "../domain/settings";
import { userSettings } from "./schema";

export async function findSettings(db: Db, userId: string): Promise<SettingsRow | undefined> {
  const [row] = await db
    .select({ timeZone: userSettings.timeZone, weekStart: userSettings.weekStart })
    .from(userSettings)
    .where(eq(userSettings.userId, userId));
  return row;
}

export async function upsertSettings(
  db: Db,
  userId: string,
  input: { timeZone: string; weekStart: WeekStart },
): Promise<void> {
  await db
    .insert(userSettings)
    .values({ userId, timeZone: input.timeZone, weekStart: input.weekStart })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: {
        timeZone: input.timeZone,
        weekStart: input.weekStart,
        updatedAt: sql`now()`,
      },
    });
}

/** One conditional statement: insert the detected zone, or fill a null zone, never replacing a stored one. */
export async function saveDetectedTimeZoneIfUnset(db: Db, userId: string, timeZone: string): Promise<void> {
  await db
    .insert(userSettings)
    .values({ userId, timeZone })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { timeZone: sql`excluded.time_zone`, updatedAt: sql`now()` },
      setWhere: isNull(userSettings.timeZone),
    });
}
