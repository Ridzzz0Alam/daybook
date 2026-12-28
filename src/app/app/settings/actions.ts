"use server";

import { refresh } from "next/cache";
import { requireSession } from "@/modules/auth/service/session";
import { saveDetectedTimeZone, updateSettings } from "@/modules/settings/service/settings";
import {
  SETTINGS_VALIDATION_MESSAGES,
  type SaveSettingsResult,
} from "./save-settings-result";

/** Refreshes the page, because every date on it depends on the zone. */
export async function detectTimeZone(timeZone: string): Promise<void> {
  const { userId } = await requireSession();
  const result = await saveDetectedTimeZone(userId, timeZone);
  if (result.ok) refresh();
}

/**
 * Refreshes the page, because every date depends on the settings, also on the pages that Next.js keeps in the document. Not in the frame
 * (`isFrame`): the router would put the page of the server over it. The frame takes its dates from the device.
 * Unexpected errors are thrown, not returned, so `onRequestError` reports them; the form shows the message.
 */
export async function saveSettings(formData: FormData, isFrame = false): Promise<SaveSettingsResult> {
  const { userId } = await requireSession();
  const result = await updateSettings(userId, {
    timeZone: formData.get("timeZone"),
    weekStart: formData.get("weekStart"),
  });
  if (result.ok) {
    if (isFrame !== true) refresh();
    return { status: "saved" };
  }
  return {
    status: "invalid",
    fieldErrors: {
      ...(result.fieldErrors.timeZone ? { timeZone: SETTINGS_VALIDATION_MESSAGES.timeZone } : {}),
      ...(result.fieldErrors.weekStart ? { weekStart: SETTINGS_VALIDATION_MESSAGES.weekStart } : {}),
    },
  };
}
