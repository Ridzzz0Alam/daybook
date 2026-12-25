import { z } from "zod";
import { type Db, getDb } from "@/lib/db/client";
import {
  isValidTimeZone,
  parseWeekStart,
  resolveSettings,
  type Settings,
} from "../domain/settings";
import { findSettings, saveDetectedTimeZoneIfUnset, upsertSettings } from "../db/queries";

export type SettingsFieldErrors = Partial<Record<"timeZone" | "weekStart", "invalid">>;

export type UpdateSettingsResult =
  | { ok: true; settings: Settings }
  | { ok: false; fieldErrors: SettingsFieldErrors };

export type SaveDetectedTimeZoneResult =
  | { ok: true }
  | { ok: false; error: "invalid_time_zone" };

const settingsInputSchema = z.object({
  timeZone: z.string().refine(isValidTimeZone),
  weekStart: z.unknown().refine((value) => parseWeekStart(value) !== null),
});

const detectedTimeZoneSchema = z.string().refine(isValidTimeZone);

export async function getSettings(userId: string, db: Db = getDb()): Promise<Settings> {
  return resolveSettings(await findSettings(db, userId));
}

export async function updateSettings(userId: string, input: unknown): Promise<UpdateSettingsResult> {
  const parsed = settingsInputSchema.safeParse(input);
  if (!parsed.success) {
    const paths = new Set(
      parsed.error.issues
        .map((issue) => issue.path[0])
        .filter((path): path is string => typeof path === "string"),
    );
    const fieldErrors: SettingsFieldErrors = {};
    if (paths.has("timeZone") || paths.size === 0) fieldErrors.timeZone = "invalid";
    if (paths.has("weekStart") || paths.size === 0) fieldErrors.weekStart = "invalid";
    return { ok: false, fieldErrors };
  }

  const weekStart = parseWeekStart(parsed.data.weekStart);
  if (weekStart === null) {
    return { ok: false, fieldErrors: { weekStart: "invalid" } };
  }
  const timeZone = parsed.data.timeZone;
  await upsertSettings(getDb(), userId, { timeZone, weekStart });
  return { ok: true, settings: { timeZone, weekStart, timeZoneStored: true } };
}

export async function saveDetectedTimeZone(
  userId: string,
  timeZone: unknown,
): Promise<SaveDetectedTimeZoneResult> {
  const parsed = detectedTimeZoneSchema.safeParse(timeZone);
  if (!parsed.success) return { ok: false, error: "invalid_time_zone" };
  await saveDetectedTimeZoneIfUnset(getDb(), userId, parsed.data);
  return { ok: true };
}
