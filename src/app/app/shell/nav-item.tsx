"use client";

import { usePathname } from "next/navigation";
import { Suspense, useId, useSyncExternalStore } from "react";
import { AppLink } from "./app-link";
import { sidebarRow } from "./styles";

type Props = { href: string; children: string; openTasks?: number };

function Item({ href, children, openTasks = 0, current }: Props & { current: boolean }) {
  const countId = useId();
  return (
    <AppLink
      href={href}
      aria-current={current ? "page" : undefined}
      aria-describedby={openTasks > 0 ? countId : undefined}
      className={`${sidebarRow} ${current ? "bg-surface-active font-medium" : "hover:bg-surface-hover"}`}
    >
      <span title={children} className="truncate">
        {children}
      </span>
      {openTasks > 0 ? (
        <span aria-hidden="true" className="ml-auto text-xs font-normal text-ink-secondary tabular-nums">
          {openTasks}
          <span id={countId} className="hidden">
            {openTasks} open {openTasks === 1 ? "task" : "tasks"}
          </span>
        </span>
      ) : null}
    </AppLink>
  );
}

/** The page that the HTML from the server was made for. On the server itself, the router knows it. */
const LOADED_PATH = typeof window === "undefined" ? null : window.location.pathname;

const subscribe = () => () => {};

/**
 * The path of the open page. If the user leaves the first page before React has taken over its HTML, the first render
 * still has to match that HTML: React does not correct attributes that differ, so the old page would stay marked.
 */
function useCurrentPath(): string {
  const pathname = usePathname();
  return useSyncExternalStore(subscribe, () => null, () => LOADED_PATH) ?? pathname;
}

function ItemWithPathname(props: Props) {
  return <Item {...props} current={useCurrentPath() === props.href} />;
}

/** A sidebar link that marks the page it leads to. While prerendering a list page, the path is not known yet. */
export function NavItem(props: Props) {
  return (
    <Suspense fallback={<Item {...props} current={false} />}>
      <ItemWithPathname {...props} />
    </Suspense>
  );
}
