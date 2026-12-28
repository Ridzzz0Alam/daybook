"use client";

import { useState } from "react";
import { buildTimeZoneOptions } from "@/modules/settings/domain/settings";
import { readProfile } from "../sync/offline/profile";
import { InstallHelp } from "./install-help";
import { SettingsForm } from "./settings-form";
import { SettingsFrame } from "./settings-frame";

/** The settings without the server, as this device knew them last. */
export function SettingsView() {
  const [settings] = useState(readProfile);
  if (!settings) return null;
  return (
    <SettingsFrame>
      <SettingsForm initialSettings={settings} timeZones={buildTimeZoneOptions(Intl.supportedValuesOf("timeZone"), [settings.timeZone])} />
      <InstallHelp />
    </SettingsFrame>
  );
}
