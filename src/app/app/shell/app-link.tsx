"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { useCopy } from "../tasks/store/tasks-provider";
import { MAIN_CONTENT } from "./app-shell";

/** The settings come from the server all the time. */
const isOnDevice = (href: string) => href !== "/app/settings";

/** With the copy on the device, `Screens` shows another page without asking the server (ADR 0017). */
function show(href: string): void {
  window.history.pushState(null, "", href);
  window.scrollTo({ top: 0 });
  document.getElementById(MAIN_CONTENT)?.scrollTo({ top: 0 });
}

/** Opens a page under `/app`. */
export function useGoTo(): (href: string) => void {
  const router = useRouter();
  const hasCopy = useCopy() !== null;
  return (href) => {
    if (hasCopy && isOnDevice(href)) show(href);
    else router.push(href);
  };
}

/** A link to a page under `/app`. */
export function AppLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const isHere = useCopy() !== null && isOnDevice(href);
  return (
    <Link
      {...rest}
      href={href}
      prefetch={isHere ? false : undefined}
      onNavigate={(event) => {
        if (!isHere) return;
        event.preventDefault();
        show(href);
      }}
    />
  );
}
