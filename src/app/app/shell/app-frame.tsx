import type { ReactNode } from "react";
import { SyncButton } from "../sync/status/sync-button";
import { AppShell } from "./app-shell";
import { NavItem } from "./nav-item";
import { SignOutButton } from "./sign-out-button";

type Props = { title: ReactNode; inbox: ReactNode; lists: ReactNode; tags: ReactNode; children: ReactNode };

/** The bar and the sidebar around every page. The parts with the user's data come from the server or, in the frame, from the device. */
export function AppFrame({ title, inbox, lists, tags, children }: Props) {
  return (
    <AppShell
      status={<SyncButton place="bar" />}
      title={title}
      sidebar={
        <>
          <nav aria-label="Primary">
            {inbox}
            <NavItem href="/app/calendar">Calendar</NavItem>
            <NavItem href="/app/search">Search</NavItem>
          </nav>
          {lists}
          {tags}
          <nav aria-label="Account" className="mt-auto border-t border-border-hairline pt-2">
            <SyncButton place="sidebar" />
            <NavItem href="/app/trash">Trash</NavItem>
            <NavItem href="/app/settings">Settings</NavItem>
            <SignOutButton />
          </nav>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
