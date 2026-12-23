"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useId } from "react";
import { sidebarRow } from "./styles";

type Props = { href: string; children: string; openTasks?: number };

function Item({ href, children, openTasks = 0, current }: Props & { current: boolean }) {
  const countId = useId();
  return (
    <Link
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
    </Link>
  );
}

function ItemWithPathname(props: Props) {
  return <Item {...props} current={usePathname() === props.href} />;
}

/** A sidebar link that marks the page it leads to. While prerendering a list page, the path is not known yet. */
export function NavItem(props: Props) {
  return (
    <Suspense fallback={<Item {...props} current={false} />}>
      <ItemWithPathname {...props} />
    </Suspense>
  );
}
