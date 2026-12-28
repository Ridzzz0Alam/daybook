import { headers } from "next/headers";
import { type ReactNode, Suspense } from "react";
import { isDeviceCopyEnabled } from "@/lib/device-copy";
import { PAGE_QUERY_HEADER } from "@/lib/page-query";
import { requireSession } from "@/modules/auth/service/session";
import { DatesProvider } from "./dates/dates-provider";
import { loadDates } from "./dates/load-dates";
import { loadLists, loadOpenCounts } from "./lists/load-lists";
import { AddressProvider } from "./shell/address-provider";
import { AppFrame } from "./shell/app-frame";
import { ListNavItem } from "./shell/list-nav-item";
import { ListsSection } from "./shell/lists-section";
import { NavItem } from "./shell/nav-item";
import { UndoProvider } from "./shell/undo";
import { ViewTitle } from "./shell/view-title";
import { DeviceCopy } from "./sync/device-copy";
import { Screens } from "./sync/screen/screens";
import { SyncAnnouncer } from "./sync/status/sync-announcer";
import { SyncProvider } from "./sync/sync-provider";
import { loadTags } from "./tags/load-tags";
import { TagsSection } from "./tags/tags-section";
import type { CountsSnapshot } from "./tasks/store/receive";
import { TasksProvider } from "./tasks/store/tasks-provider";
import { loadSettings } from "./settings/load-settings";
import { TimeZoneDetector } from "./time-zone-detector";

/** Everything that a part of the frame or a page needs around it. */
function Providers({ children }: { children: ReactNode }) {
  return (
    <SyncProvider isOn={isDeviceCopyEnabled()}>
      <TasksProvider>
        <UndoProvider>
          <DatesProvider start={loadDates()}>{children}</DatesProvider>
        </UndoProvider>
      </TasksProvider>
    </SyncProvider>
  );
}

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <Providers>
      <Suspense fallback={null}>
        <SessionGate />
      </Suspense>
      <AppFrame
        title={
          <Suspense fallback="Daybook">
            <CurrentTitle />
          </Suspense>
        }
        inbox={
          <Suspense fallback={<NavItem href="/app">Inbox</NavItem>}>
            <Inbox />
          </Suspense>
        }
        lists={
          <Suspense fallback={<ListsSkeleton />}>
            <Lists />
          </Suspense>
        }
        tags={
          <Suspense fallback={null}>
            <Tags />
          </Suspense>
        }
      >
        <AddressProvider query={loadQuery()}>
          <Screens>{children}</Screens>
          <SyncAnnouncer />
          <Suspense fallback={null}>
            <CopyOnDevice />
          </Suspense>
        </AddressProvider>
      </AppFrame>
    </Providers>
  );
}

async function loadQuery(): Promise<string> {
  return (await headers()).get(PAGE_QUERY_HEADER) ?? "";
}

async function SessionGate() {
  const settings = await loadSettings();
  return settings.timeZoneStored ? null : <TimeZoneDetector />;
}

async function CopyOnDevice() {
  if (!isDeviceCopyEnabled()) return null;
  const [{ userId }, { timeZoneStored }] = await Promise.all([requireSession(), loadSettings()]);
  return <DeviceCopy userId={userId} timeZoneStored={timeZoneStored} />;
}

async function CurrentTitle() {
  const [{ lists }, tags] = await Promise.all([loadLists(), loadTags()]);
  return <ViewTitle lists={lists} tags={tags} />;
}

/** Every list is in it, those without open tasks too, so that the browser knows their count is 0. */
async function loadCounts(): Promise<CountsSnapshot> {
  const [{ inbox, lists }, counts] = await Promise.all([loadLists(), loadOpenCounts()]);
  return { kind: "counts", open: Object.fromEntries([inbox, ...lists].map(({ id }) => [id, counts[id] ?? 0])) };
}

async function Inbox() {
  const [{ inbox }, counts] = await Promise.all([loadLists(), loadCounts()]);
  return (
    <ListNavItem href="/app" listId={inbox.id} counts={counts}>
      {inbox.name}
    </ListNavItem>
  );
}

async function Lists() {
  const [{ folders, lists }, counts] = await Promise.all([loadLists(), loadCounts()]);
  return <ListsSection folders={folders} lists={lists} counts={counts} />;
}

async function Tags() {
  return <TagsSection tags={await loadTags()} />;
}

function ListsSkeleton() {
  return (
    <div aria-hidden="true" className="mt-4 space-y-2 px-3">
      {[1, 2, 3].map((row) => (
        <div key={row} className="h-8 animate-pulse rounded-lg bg-surface-active motion-reduce:animate-none" />
      ))}
    </div>
  );
}
