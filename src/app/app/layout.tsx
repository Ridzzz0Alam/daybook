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
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-surface-card focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:outline-2 focus:outline-offset-2 focus:outline-focus-ring"
      >
        Skip to main content
      </a>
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
