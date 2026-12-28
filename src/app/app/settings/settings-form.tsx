"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  buildTimeZoneOptions,
  isValidTimeZone,
  parseWeekStart,
  type Settings,
  type WeekStart,
} from "@/modules/settings/domain/settings";
import { NeedsConnection } from "../shell/needs-connection";
import { readProfile, saveProfile } from "../sync/offline/profile";
import { useLacksConnection, useSyncState } from "../sync/sync-provider";
import { saveSettings } from "./actions";
import {
  SAVE_SETTINGS_ERROR_MESSAGE,
  type SettingsFieldErrorMessages,
} from "./save-settings-result";

const focusRing =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:focus-visible:outline-zinc-100";

const weekStartOptions: readonly { value: WeekStart; label: string }[] = [
  { value: 1, label: "Monday" },
  { value: 0, label: "Sunday" },
  { value: 6, label: "Saturday" },
];

const subscribeToTimeZone = () => () => {};
const getBrowserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const getServerTimeZone = () => null;

export function SettingsForm({
  initialSettings,
  timeZones,
}: {
  initialSettings: Settings;
  timeZones: string[];
}) {
  const browserTimeZone = useSyncExternalStore(
    subscribeToTimeZone,
    getBrowserTimeZone,
    getServerTimeZone,
  );
  const validBrowserTimeZone =
    browserTimeZone && isValidTimeZone(browserTimeZone) ? browserTimeZone : null;

  const [selectedTimeZone, setSelectedTimeZone] = useState<string | null>(null);
  const [weekStart, setWeekStart] = useState<WeekStart>(initialSettings.weekStart);
  const [timeZoneStored, setTimeZoneStored] = useState(initialSettings.timeZoneStored);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<SettingsFieldErrorMessages>({});
  const [formError, setFormError] = useState<string | null>(null);
  const submitting = useRef(false);
  const lacksConnection = useLacksConnection();
  const { isFrame, userId } = useSyncState();

  const timeZone =
    selectedTimeZone ??
    (!initialSettings.timeZoneStored && validBrowserTimeZone
      ? validBrowserTimeZone
      : initialSettings.timeZone);
  const timeZoneOptions =
    validBrowserTimeZone && !timeZones.includes(validBrowserTimeZone)
      ? buildTimeZoneOptions(timeZones, [validBrowserTimeZone])
      : timeZones;
  const timeZoneError = fieldErrors.timeZone;
  const weekStartError = fieldErrors.weekStart;
  const helperText =
    !timeZoneStored && !validBrowserTimeZone
      ? "Defaulting to UTC until a time zone is saved."
      : "Used for due dates, calendars, and reminders.";

  // The cleanup also runs when Next.js hides this page after a navigation, so old messages never come back.
  useEffect(() => {
    function clearFeedback() {
      setStatusMessage("");
      setFieldErrors({});
      setFormError(null);
    }
    window.addEventListener("pagehide", clearFeedback);
    return () => {
      window.removeEventListener("pagehide", clearFeedback);
      clearFeedback();
    };
  }, []);

  function changeTimeZone(next: string) {
    setSelectedTimeZone(next);
    setStatusMessage("");
    setFormError(null);
    setFieldErrors((current) => {
      const nextErrors = { ...current };
      delete nextErrors.timeZone;
      return nextErrors;
    });
  }

  function changeWeekStart(next: WeekStart) {
    setWeekStart(next);
    setStatusMessage("");
    setFormError(null);
    setFieldErrors((current) => {
      const nextErrors = { ...current };
      delete nextErrors.weekStart;
      return nextErrors;
    });
  }

  async function handleSave(formData: FormData) {
    if (submitting.current || lacksConnection) return;
    submitting.current = true;
    setBusy(true);
    setStatusMessage("");
    setFieldErrors({});
    setFormError(null);
    try {
      const result = await saveSettings(formData, isFrame);
      if (result.status === "saved") {
        setTimeZoneStored(true);
        // The frame has its dates from there. Every other page gets them from the server again.
        const profile = isFrame ? readProfile() : null;
        if (profile && profile.userId === userId) saveProfile({ ...profile, timeZone, weekStart, timeZoneStored: true });
        setStatusMessage("Settings saved.");
      } else {
        setFieldErrors(result.fieldErrors);
      }
    } catch (error) {
      // The action redirects to `/` when the session has ended; that arrives here as an error for Next.js.
      unstable_rethrow(error);
      setFormError(SAVE_SETTINGS_ERROR_MESSAGE);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <form
      action={handleSave}
      // React resets the form after the action, which would put the fields back to the server's values while
      // our state still holds the user's choice.
      onReset={(event) => event.preventDefault()}
      noValidate
      className="mt-6 rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900"
    >
      {formError ? (
        <p
          role="alert"
          className="mb-6 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200"
        >
          {formError}
        </p>
      ) : null}

      <label htmlFor="time-zone" className="block text-sm font-medium">
        Time zone
      </label>
      <select
        id="time-zone"
        name="timeZone"
        value={timeZone}
        onChange={(event) => changeTimeZone(event.target.value)}
        aria-invalid={timeZoneError ? "true" : undefined}
        aria-describedby={timeZoneError ? "time-zone-help time-zone-error" : "time-zone-help"}
        className={`mt-2 block h-11 w-full rounded-lg border bg-white px-3 text-sm dark:bg-zinc-950 ${focusRing} ${
          timeZoneError ? "border-red-500" : "border-zinc-500"
        }`}
      >
        {timeZoneOptions.map((zone) => (
          <option key={zone} value={zone}>
            {zone}
          </option>
        ))}
      </select>
      <p id="time-zone-help" className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
        {helperText}
      </p>
      {validBrowserTimeZone && validBrowserTimeZone !== timeZone ? (
        <button
          type="button"
          onClick={() => changeTimeZone(validBrowserTimeZone)}
          className={`mt-2 inline-flex text-left text-sm font-medium underline underline-offset-4 ${focusRing}`}
        >
          Use browser time zone ({validBrowserTimeZone})
        </button>
      ) : null}
      {timeZoneError ? (
        <p id="time-zone-error" role="alert" className="mt-2 text-sm text-red-700 dark:text-red-400">
          {timeZoneError}
        </p>
      ) : null}

      <fieldset
        role="radiogroup"
        className="mt-6"
        aria-invalid={weekStartError ? "true" : undefined}
        aria-describedby={weekStartError ? "week-start-error" : undefined}
      >
        <legend className="text-sm font-medium">Week starts on</legend>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {weekStartOptions.map((option) => (
            <label
              key={option.value}
              className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm font-medium ${
                weekStartError
                  ? "border-red-500 has-[:checked]:border-red-500 has-[:checked]:bg-red-50 dark:has-[:checked]:bg-red-950/30"
                  : "border-zinc-500 has-[:checked]:border-zinc-900 has-[:checked]:bg-zinc-50 dark:has-[:checked]:border-zinc-100 dark:has-[:checked]:bg-zinc-800/60"
              }`}
            >
              <input
                type="radio"
                name="weekStart"
                value={option.value}
                checked={weekStart === option.value}
                onChange={(event) => {
                  const parsed = parseWeekStart(event.target.value);
                  if (parsed !== null) changeWeekStart(parsed);
                }}
                aria-describedby={weekStartError ? "week-start-error" : undefined}
                className="size-4 shrink-0 accent-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 dark:accent-zinc-100 dark:focus-visible:outline-zinc-100"
              />
              {option.label}
            </label>
          ))}
        </div>
        {weekStartError ? (
          <p
            id="week-start-error"
            role="alert"
            className="mt-2 text-sm text-red-700 dark:text-red-400"
          >
            {weekStartError}
          </p>
        ) : null}
      </fieldset>

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <div>
          <button
            type="submit"
            aria-disabled={busy || lacksConnection ? "true" : undefined}
            aria-busy={busy ? "true" : undefined}
            aria-describedby={lacksConnection ? "save-connection" : undefined}
            className={`h-11 rounded-lg px-5 text-sm font-medium ${focusRing} ${
              lacksConnection
                ? "border border-border-control text-ink-secondary"
                : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            } ${busy ? "cursor-wait opacity-70" : ""}`}
          >
            {busy ? "Saving…" : "Save settings"}
          </button>
          {lacksConnection ? <NeedsConnection id="save-connection" className="mt-1" /> : null}
        </div>
        <p role="status" aria-live="polite" className="text-sm text-emerald-700 dark:text-emerald-400">
          {statusMessage}
        </p>
      </div>
    </form>
  );
}
