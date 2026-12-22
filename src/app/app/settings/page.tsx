import type { Metadata } from "next";
import { Suspense } from "react";
import { requireSession } from "@/modules/auth/service/session";
import { buildTimeZoneOptions } from "@/modules/settings/domain/settings";
import { getSettings } from "@/modules/settings/service/settings";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = {
  title: "Settings — Daybook",
};

export default function SettingsPage() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
      <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Choose how dates and weeks work across Daybook.
      </p>
      <Suspense
        fallback={
          <div className="mt-6 rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">Loading settings…</p>
          </div>
        }
      >
        <SettingsContent />
      </Suspense>
    </div>
  );
}

async function SettingsContent() {
  const { userId } = await requireSession();
  const settings = await getSettings(userId);
  const timeZones = buildTimeZoneOptions(Intl.supportedValuesOf("timeZone"), [settings.timeZone]);
  return <SettingsForm initialSettings={settings} timeZones={timeZones} />;
}
