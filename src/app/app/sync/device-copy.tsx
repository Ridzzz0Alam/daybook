"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { useDates } from "../dates/dates-provider";
import { useTasks } from "../tasks/store/tasks-provider";
import type { Device } from "./device";

declare global {
  interface Window {
    /** For the e2e tests, from when the screens show the copy. Only there with `DEVICE_COPY_ENABLED`. */
    daybookDevice?: Device;
  }
}

/** Keeps a copy of everything on the device, which the screens show then. It is loaded after the page, so the page does not wait for it. */
export function DeviceCopy({ userId }: { userId: string }) {
  const { store, actionSwitch } = useTasks();
  const { timeZone } = useDates();
  const [device, setDevice] = useState<Device | null>(null);
  const timeZoneNow = useEffectEvent(() => timeZone);

  useEffect(() => {
    let isGone = false;
    let stop = () => {};
    void (async () => {
      const { startDevice } = await import("./start-device");
      if (isGone) return;
      const started = await startDevice(userId, { store, actionSwitch }, () => timeZoneNow());
      if (isGone) return started.stop();
      stop = started.stop;
      setDevice(started.device);
      await started.shown;
      window.daybookDevice = started.device;
    })().catch(reportError);
    return () => {
      isGone = true;
      stop();
    };
  }, [userId, store, actionSwitch]);

  useEffect(() => device?.setTimeZone(timeZone), [device, timeZone]);
  return null;
}
