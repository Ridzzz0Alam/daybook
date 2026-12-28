"use client";

import { useEffect, useEffectEvent } from "react";
import { authClient } from "@/modules/auth/client";
import { useDates } from "../dates/dates-provider";
import { useTasks } from "../tasks/store/tasks-provider";
import { finishLeaving, forget, leavePage, stayHere, watchAccount } from "./account/account";
import { settle, unsavedText } from "./account/settle";
import type { Device } from "./device";
import { useDevice, useSyncHolder } from "./sync-provider";

declare global {
  interface Window {
    /** For the e2e tests, from when the screens show the copy. Only there with `DEVICE_COPY_ENABLED`. */
    daybookDevice?: Device;
  }
}

/** Ends a session that an earlier page was asked to end. False if the server cannot be reached: then the user just goes on. */
async function endOldSession(userId: string): Promise<boolean> {
  const { error } = await authClient.signOut().catch(() => ({ error: true }));
  if (error) {
    stayHere(userId);
    return false;
  }
  await forget(userId);
  return true;
}

/** Keeps a copy of everything on the device, which the screens show then. It is loaded after the page, so the page does not wait for it. */
export function DeviceCopy({ userId }: { userId: string }) {
  const { store, actionSwitch } = useTasks();
  const holder = useSyncHolder();
  const { timeZone } = useDates();
  const device = useDevice();
  const timeZoneNow = useEffectEvent(() => timeZone);

  useEffect(() => {
    let isGone = false;
    let stop = () => {};

    /** Somebody else is signed in now. What was typed is kept for this user, and the page is loaded again for the other one. */
    let isLeaving = false;
    async function makeWay() {
      if (isLeaving) return;
      isLeaving = true;
      await settle({ store, actionSwitch }, 1_000);
      leavePage("/app");
    }
    const stopWatching = watchAccount(userId, { onLeft: () => leavePage("/"), onOther: () => void makeWay(), unsaved: () => unsavedText(store) });
    holder.set({ userId });

    void (async () => {
      if ((await finishLeaving(userId)) && (await endOldSession(userId))) return leavePage("/");
      const { startDevice } = await import("./start-device");
      if (isGone) return;
      const started = await startDevice(userId, { store, actionSwitch }, () => timeZoneNow());
      if (isGone) return started.stop();
      const unsubscribe = started.device.subscribe(() => {
        if (started.device.getView().status === "other_user") void makeWay();
      });
      stop = () => {
        unsubscribe();
        holder.set({ device: null });
        started.stop();
      };
      holder.set({ device: started.device });
      await started.shown;
      window.daybookDevice = started.device;
    })().catch((error: unknown) => {
      holder.set({ isFailed: true });
      reportError(error);
    });
    return () => {
      isGone = true;
      stopWatching();
      stop();
    };
  }, [userId, store, actionSwitch, holder]);

  useEffect(() => device?.setTimeZone(timeZone), [device, timeZone]);
  return null;
}
