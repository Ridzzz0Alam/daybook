"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { useIsOnline, useSyncState } from "../sync/sync-provider";
import { useCopy, useTasks } from "../tasks/store/tasks-provider";
import { MAIN_CONTENT } from "./app-shell";

const isFor = (href: string, hasCopy: boolean, isOnline: boolean) => hasCopy && (href !== "/app/settings" || !isOnline);

/** Whether the device can show a page. With a connection the settings come from the server, because other devices do not tell this one of changes there. */
function useIsOnDevice(): (href: string) => boolean {
  const hasCopy = useCopy() !== null;
  const isOnline = useIsOnline();
  return (href) => isFor(href, hasCopy, isOnline);
}

/** With the copy on the device, `Screens` shows another page without asking the server (ADR 0017). */
function show(href: string): void {
  window.history.pushState(null, "", href);
  window.scrollTo({ top: 0 });
  document.getElementById(MAIN_CONTENT)?.scrollTo({ top: 0 });
}

/** Opens a page under `/app`. */
export function useGoTo(): (href: string) => void {
  const router = useRouter();
  const { store } = useTasks();
  const { isFrame } = useSyncState();
  return (href) => {
    // Asked only now: the copy may have come while a change waited for it, and only the copy has what that made.
    if (isFor(href, store.getCopy() !== null, navigator.onLine)) show(href);
    // The router does not know the page that the frame shows.
    else if (isFrame) window.location.assign(href);
    else router.push(href);
  };
}

/** A link to a page under `/app`. */
export function AppLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const isHere = useIsOnDevice()(href);
  const { isFrame } = useSyncState();
  return (
    <Link
      {...rest}
      href={href}
      prefetch={isHere || isFrame ? false : undefined}
      onNavigate={(event) => {
        if (!isHere && !isFrame) return;
        event.preventDefault();
        if (isHere) show(href);
        else window.location.assign(href);
      }}
    />
  );
}
