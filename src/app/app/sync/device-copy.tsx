"use client";

import { useEffect } from "react";
import type { Device } from "./device";

declare global {
  interface Window {
    /** For the e2e tests, as long as no screen uses the copy (005-T4). Only there with `DEVICE_COPY_ENABLED`. */
    daybookDevice?: Device;
  }
}

/** Keeps a copy of everything on the device. It is loaded after the page, so the page does not wait for it. */
export function DeviceCopy({ userId }: { userId: string }) {
  useEffect(() => {
    let isGone = false;
    let stop = () => {};
    void (async () => {
      const { startDevice } = await import("./start-device");
      if (isGone) return;
      const started = await startDevice(userId);
      if (isGone) return started.stop();
      stop = started.stop;
      window.daybookDevice = started.device;
    })().catch(reportError);
    return () => {
      isGone = true;
      stop();
    };
  }, [userId]);
  return null;
}
