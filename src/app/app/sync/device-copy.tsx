"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { authClient } from "@/modules/auth/client";
import type { GateProblem } from "../actions/action-gate";
import { useDates } from "../dates/dates-provider";
import { useTasks } from "../tasks/store/tasks-provider";
import { finishLeaving, forget, forgetOffline, leavePage, stayHere, watchAccount } from "./account/account";
import { settle, unsavedText } from "./account/settle";
import { dropOtherProfile, saveProfile } from "./offline/profile";
import { registerWorker } from "./offline/register-worker";
import type { Device } from "./device";
import { useDevice, useDeviceView, useSyncHolder } from "./sync-provider";

declare global {
  interface Window {
    /** For the e2e tests, from when the screens show the copy. */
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
  const { store, gate } = useTasks();
  const holder = useSyncHolder();
  const { timeZone, weekStart, locale } = useDates();
  const device = useDevice();
  const timeZoneNow = useEffectEvent(() => timeZone);
  /** Counts how often the user tried again to open a copy. */
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isGone = false;
    let stop = () => {};

    /** Loads another page. What waits is only in the memory of this one: then it stays, without its copy, and says that it was not saved. */
    function leave(url: string, problem: GateProblem) {
      // It stays already, so that the user can read that.
      if (isGone) return;
      if (!gate.isHolding) return leavePage(url);
      isGone = true;
      stop();
      stop = () => {};
      gate.failForGood(problem);
    }

    /** Somebody else is signed in now. What was typed is kept for this user, and the page is loaded again for the other one. */
    let isLeaving = false;
    async function makeWay() {
      if (isLeaving) return;
      isLeaving = true;
      // A change that is being written would be lost with the page.
      if (!gate.isHolding) await settle({ store, gate });
      leave("/app", "other_user");
    }
    const stopWatching = watchAccount(userId, { onLeft: () => leave("/", "signed_out"), onOther: () => void makeWay(), unsaved: () => (gate.isIdle ? unsavedText(store) : "busy") });
    holder.set({ userId, isFailed: false });

    let problem: GateProblem = "storage";
    void (async () => {
      const { isFrame } = holder.get();
      if (await finishLeaving(userId)) {
        const end = await endOldSession(userId, isFrame);
        if (end === "left") return leave("/", "signed_out");
        if (end === "left_offline") {
          holder.set({ isFailed: true });
          return gate.failForGood("signed_out");
        }
      }
      problem = "unreachable";
      const { startDevice } = await import("./start-device");
      problem = "storage";
      if (isGone) return;
      const started = await startDevice(userId, { store, gate }, () => timeZoneNow(), isFrame, () => isGone);
      if (!started) return;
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
      if (isGone) return;
      holder.set({ isFailed: true });
      gate.retryWith(() => setAttempt((count) => count + 1));
      gate.fail(problem);
      reportError(error);
    });
    return () => {
      isGone = true;
      stopWatching();
      stop();
    };
  }, [userId, store, gate, holder, attempt]);

  useEffect(() => {
    if (!holder.get().isFrame) dropOtherProfile(userId);
  }, [holder, userId]);

  useEffect(() => device?.setTimeZone(timeZone), [device, timeZone]);
  // Only while the server answers this user: an old tab must not put itself before somebody who signed in since. After a change in the settings,
  // the server sends the page again.
  const isConfirmed = useDeviceView()?.status === "done";
  useEffect(() => {
    if (isConfirmed && !holder.get().isFrame) saveProfile({ userId, timeZone, weekStart, locale, timeZoneStored });
  }, [isConfirmed, holder, userId, timeZone, weekStart, locale, timeZoneStored]);
  return null;
}
