"use client";

import { useEffect, useRef } from "react";
import { isValidTimeZone } from "@/modules/settings/domain/settings";
import { detectTimeZone } from "./settings/actions";

export function TimeZoneDetector() {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (isValidTimeZone(timeZone)) {
      void detectTimeZone(timeZone).catch(() => undefined);
    }
  }, []);

  return null;
}
