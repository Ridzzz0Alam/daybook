"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { sidebarRow } from "./styles";

type Props = { href: string; children: string };

function Item({ href, children, current }: Props & { current: boolean }) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={`${sidebarRow} ${current ? "bg-surface-active font-medium" : "hover:bg-surface-hover"}`}
    >
      <span title={children} className="truncate">
        {children}
      </span>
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
