"use client";

import { useEffect, useSyncExternalStore } from "react";
import { DatesProvider } from "../app/dates/dates-provider";
import { AddressProvider } from "../app/shell/address-provider";
import { AppFrame } from "../app/shell/app-frame";
import { ListNavItem } from "../app/shell/list-nav-item";
import { ListsSection } from "../app/shell/lists-section";
import { UndoProvider } from "../app/shell/undo";
import { ViewTitle } from "../app/shell/view-title";
import { DeviceCopy } from "../app/sync/device-copy";
import { type Profile, readProfile, subscribeToProfile } from "../app/sync/offline/profile";
import { ScreenOfFrame } from "../app/sync/screen/screens";
import { SyncAnnouncer } from "../app/sync/status/sync-announcer";
import { SyncProvider, useDeviceView, useSyncState } from "../app/sync/sync-provider";
import { TagsSection } from "../app/tags/tags-section";
import type { Snapshot } from "../app/tasks/store/receive";
import { TasksProvider, useCopy } from "../app/tasks/store/tasks-provider";
import { OfflinePage } from "./offline-page";

const COUNTS: Extract<Snapshot, { kind: "counts" }> = { kind: "counts", open: {} };
/** Only the server needs it. */
const NO_QUERY = Promise.resolve("");

/** The empty app. In the browser it draws itself from the copy on the device, for whoever used Daybook last. */
export function Frame() {
  // While the build makes this page nobody knows the user or the address, and the first render has to be the same.
  const profile = useSyncExternalStore(subscribeToProfile, readProfile, () => undefined);
  if (profile === undefined) return <EmptyFrame />;
  if (profile === null) return <OfflinePage />;
  return <FrameOf key={profile.userId} profile={profile} />;
}

function FrameOf({ profile }: { profile: Profile }) {
  const { timeZone, weekStart, timeZoneStored, locale, userId } = profile;
  return (
    <SyncProvider isOn isFrame>
      <TasksProvider>
        <UndoProvider>
          <DatesProvider start={{ now: new Date(), timeZone, weekStart, locale }}>
            <AddressProvider query={NO_QUERY}>
              <App />
              <DeviceCopy userId={userId} timeZoneStored={timeZoneStored} />
            </AddressProvider>
          </DatesProvider>
        </UndoProvider>
      </TasksProvider>
    </SyncProvider>
  );
}

function App() {
  const copy = useCopy();
  const view = useDeviceView();
  const { isFailed } = useSyncState();
  // `/` leads a signed-in user here with a connection too.
  const hasCopy = copy !== null;
  useEffect(() => {
    if (hasCopy && window.location.pathname === "/") window.history.replaceState(null, "", "/app");
  }, [hasCopy]);

  if (isFailed || (view && !view.isComplete)) return <OfflinePage />;
  if (!copy) return <EmptyFrame />;
  const { overview, tags } = copy;
  const { inbox, folders, lists } = overview;
  return (
    <AppFrame
      title={<ViewTitle lists={lists} tags={tags} />}
      inbox={
        <ListNavItem href="/app" listId={inbox.id} counts={COUNTS}>
          {inbox.name}
        </ListNavItem>
      }
      lists={<ListsSection folders={folders} lists={lists} counts={COUNTS} />}
      tags={<TagsSection tags={tags} />}
    >
      <ScreenOfFrame />
      <SyncAnnouncer />
    </AppFrame>
  );
}

/** The places of the bar and the sidebar, for the moment until the copy is read. */
function EmptyFrame() {
  return (
    <div aria-busy="true" className="flex min-h-dvh flex-col lg:h-dvh lg:flex-row">
      <div className="flex h-14 items-center border-b border-border-hairline bg-surface-card px-4 text-sm font-medium lg:hidden">Daybook</div>
      <div className="hidden w-64 shrink-0 border-r border-border-hairline bg-surface-sidebar p-2 lg:block">
        <p className="flex min-h-11 items-center pl-3 text-base font-semibold tracking-tight">Daybook</p>
      </div>
      <div className="flex-1 bg-surface-card" />
    </div>
  );
}
