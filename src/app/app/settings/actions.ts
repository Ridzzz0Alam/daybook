"use server";

import { requireSession } from "@/modules/auth/service/session";
import { saveDetectedTimeZone, updateSettings } from "@/modules/settings/service/settings";
import {
  SETTINGS_VALIDATION_MESSAGES,
  type SaveSettingsResult,
} from "./save-settings-result";

export async function detectTimeZone(timeZone: string): Promise<void> {
  const { userId } = await requireSession();
  await saveDetectedTimeZone(userId, timeZone);
}

export async function saveSettings(formData: FormData): Promise<SaveSettingsResult> {
  const { userId } = await requireSession();
  try {
    const result = await updateSettings(userId, {
      timeZone: formData.get("timeZone"),
      weekStart: formData.get("weekStart"),
    });
    if (!result.ok) {
      return {
        status: "invalid",
        fieldErrors: {
          ...(result.fieldErrors.timeZone
            ? { timeZone: SETTINGS_VALIDATION_MESSAGES.timeZone }
            : {}),
          ...(result.fieldErrors.weekStart
            ? { weekStart: SETTINGS_VALIDATION_MESSAGES.weekStart }
            : {}),
        },
      };
    }
    return { status: "saved" };
  } catch {
    return { status: "error" };
  }
}
