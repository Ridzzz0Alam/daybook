import type { Metadata } from "next";
import { Suspense } from "react";
import { buildTimeZoneOptions } from "@/modules/settings/domain/settings";
import { loadSettings } from "./load-settings";
import { isDeviceCopyEnabled } from "@/lib/device-copy";
import { InstallHelp } from "./install-help";
import { SettingsForm } from "./settings-form";
import { SettingsFrame } from "./settings-frame";

export const metadata: Metadata = {
  title: "Settings — Daybook",
};

export default function SettingsPage() {
  return (
    <SettingsFrame>
      <Suspense
        fallback={
          <div className="mt-6 rounded-xl border border-zinc-200 bg-white p-6 sm:p-8 dark:border-zinc-800 dark:bg-zinc-900">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">Loading settings…</p>
          </div>
        }
      >
        <SettingsContent />
      </Suspense>
      {isDeviceCopyEnabled() ? <InstallHelp /> : null}
    </SettingsFrame>
  );
}

async function SettingsContent() {
  const settings = await loadSettings();
  const timeZones = buildTimeZoneOptions(Intl.supportedValuesOf("timeZone"), [settings.timeZone]);
  return <SettingsForm initialSettings={settings} timeZones={timeZones} />;
}
