import { Suspense } from "react";
import { requireSession } from "@/modules/auth/service/session";
import { getSettings } from "@/modules/settings/service/settings";
import { AppHeader } from "./app-header";
import { TimeZoneDetector } from "./time-zone-detector";

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex min-h-dvh flex-col bg-zinc-50 text-zinc-950 dark:bg-zinc-950 dark:text-zinc-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-zinc-950 focus:outline-2 focus:outline-offset-2 focus:outline-zinc-900 dark:focus:bg-zinc-900 dark:focus:text-zinc-50 dark:focus:outline-zinc-100"
      >
        Skip to main content
      </a>
      <AppHeader />
      <Suspense fallback={null}>
        <SessionGate />
      </Suspense>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-2xl flex-1 px-4 py-10 sm:px-6"
      >
        {children}
      </main>
    </div>
  );
}

async function SessionGate() {
  const { userId } = await requireSession();
  const settings = await getSettings(userId);
  return settings.timeZoneStored ? null : <TimeZoneDetector />;
}
