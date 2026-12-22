import { Suspense } from "react";
import { requireSession } from "@/modules/auth/service/session";
import { getSettings } from "@/modules/settings/service/settings";
import { loadLists } from "./lists/load-lists";
import { AppShell } from "./shell/app-shell";
import { ListsSection } from "./shell/lists-section";
import { NavItem } from "./shell/nav-item";
import { SignOutButton } from "./shell/sign-out-button";
import { ViewTitle } from "./shell/view-title";
import { TimeZoneDetector } from "./time-zone-detector";

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <>
      <Suspense fallback={null}>
        <SessionGate />
      </Suspense>
      <AppShell
        title={
          <Suspense fallback="Daybook">
            <CurrentTitle />
          </Suspense>
        }
        sidebar={
          <>
            <nav aria-label="Primary">
              <NavItem href="/app">Inbox</NavItem>
            </nav>
            <Suspense fallback={<ListsSkeleton />}>
              <Lists />
            </Suspense>
            <nav aria-label="Account" className="mt-auto border-t border-border-hairline pt-2">
              <NavItem href="/app/settings">Settings</NavItem>
              <SignOutButton />
            </nav>
          </>
        }
      >
        {children}
      </AppShell>
    </>
  );
}

async function SessionGate() {
  const { userId } = await requireSession();
  const settings = await getSettings(userId);
  return settings.timeZoneStored ? null : <TimeZoneDetector />;
}

async function CurrentTitle() {
  return <ViewTitle lists={(await loadLists()).lists} />;
}

async function Lists() {
  const { folders, lists } = await loadLists();
  return <ListsSection folders={folders} lists={lists} />;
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
