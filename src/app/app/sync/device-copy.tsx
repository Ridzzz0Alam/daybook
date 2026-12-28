"use client";

import { useEffect, useEffectEvent } from "react";
import { authClient } from "@/modules/auth/client";
import { useDates } from "../dates/dates-provider";
import { useTasks } from "../tasks/store/tasks-provider";
import { finishLeaving, forget, forgetOffline, leavePage, stayHere, watchAccount } from "./account/account";
import { settle, unsavedText } from "./account/settle";
import { saveProfile } from "./offline/profile";
import { registerWorker } from "./offline/register-worker";
import type { Device } from "./device";
import { useDevice, useDeviceView, useSyncHolder } from "./sync-provider";

declare global {
  interface Window {
    /** For the e2e tests, from when the screens show the copy. Only there with `DEVICE_COPY_ENABLED`. */
    daybookDevice?: Device;
  }
}

/**
 * Ends a session that an earlier page was asked to end. If the server cannot be reached, a page that it has just sent goes on as before. The
 * frame shows what is on the device, and that is what the user wanted to be gone.
 */
async function endOldSession(userId: string, isFrame: boolean): Promise<"left" | "stays" | "left_offline"> {
  const { error } = await authClient.signOut().catch(() => ({ error: true }));
  if (!error) {
    await forget(userId);
    return "left";
  }
  if (isFrame) {
    await forgetOffline();
    return "left_offline";
  }
  stayHere(userId);
  return "stays";
}

/** Keeps a copy of everything on the device, which the screens show then. It is loaded after the page, so the page does not wait for it. */
export function DeviceCopy({ userId, timeZoneStored }: { userId: string; timeZoneStored: boolean }) {
  const { store, actionSwitch } = useTasks();
  const holder = useSyncHolder();
  const { timeZone, weekStart, locale } = useDates();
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
      const { isFrame } = holder.get();
      if (await finishLeaving(userId)) {
        const end = await endOldSession(userId, isFrame);
        if (end === "left") return leavePage("/");
        if (end === "left_offline") return holder.set({ isFailed: true });
      }
      const { startDevice } = await import("./start-device");
      if (isGone) return;
      const started = await startDevice(userId, { store, actionSwitch }, () => timeZoneNow(), isFrame);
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
      registerWorker();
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
  // Only while the server answers this user: an old tab must not put itself before somebody who signed in since. After a change in the settings,
  // the server sends the page again.
  const isConfirmed = useDeviceView()?.status === "done";
  useEffect(() => {
    if (isConfirmed && !holder.get().isFrame) saveProfile({ userId, timeZone, weekStart, locale, timeZoneStored });
  }, [isConfirmed, holder, userId, timeZone, weekStart, locale, timeZoneStored]);
  return null;
}
