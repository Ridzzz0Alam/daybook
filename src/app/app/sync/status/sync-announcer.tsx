"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAnnounce } from "../../shell/app-shell";
import { useDeviceView, useIsOnline } from "../sync-provider";
import { countUnsent, titleOf } from "./sync-status";

/** Tells a screen reader when the connection goes and comes back, and what could not be saved. Never how many changes wait. */
export function SyncAnnouncer() {
  const announce = useAnnounce();
  const view = useDeviceView();
  const isOnline = useIsOnline();
  const wasOffline = useRef(false);
  const known = useRef<Set<string> | null>(null);
  const say = useEffectEvent(announce);
  // In a place of its own: "Back online" comes at the same moment and would take its place.
  const [refusal, setRefusal] = useState("");

  const isSaved = view !== null && view.status === "done" && countUnsent(view) === 0;
  useEffect(() => {
    if (!isOnline) {
      if (!wasOffline.current && view) say("You are offline. Changes are kept on this device.");
      wasOffline.current = view !== null;
    }
  }, [isOnline, view]);

  const problems = view?.problems;
  const hasProblems = (problems?.length ?? 0) > 0;
  // The last sync may have ended well before the connection went.
  const syncedAt = view?.syncedAt ?? null;
  const offlineAt = useRef<number | null>(null);
  useEffect(() => {
    if (!isOnline) {
      offlineAt.current = syncedAt;
      return;
    }
    if (!wasOffline.current || !isSaved || syncedAt === offlineAt.current) return;
    wasOffline.current = false;
    say(hasProblems ? "Back online. All other changes are saved." : "Back online. All changes are saved.");
  }, [isOnline, isSaved, syncedAt, hasProblems]);

  useEffect(() => {
    if (!problems) return;
    const before = known.current;
    known.current = new Set(problems.map(({ change }) => change.id));
    // Those from before were announced then, or are in the status that was there from the start.
    const added = before && problems.filter(({ change }) => !before.has(change.id));
    if (added?.[0]) setRefusal(`Could not save a change to “${titleOf(added[0])}”.`);
  }, [problems]);
  // Outside the page's content, which is inert while the menu is open. There is a view only in the browser, and before anything can be refused.
  if (!view) return null;
  return createPortal(
    <p role="status" className="sr-only">
      {refusal}
    </p>,
    document.body,
  );
}
