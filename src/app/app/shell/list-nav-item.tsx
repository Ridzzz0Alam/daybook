"use client";

import type { CountsSnapshot } from "../tasks/store/receive";
import { useTaskView } from "../tasks/store/tasks-provider";
import { NavItem } from "./nav-item";

/** The link to a list, with how many open tasks it has. The number follows changes at once. */
export function ListNavItem({
  href,
  listId,
  counts,
  children,
}: {
  href: string;
  listId: string;
  counts: CountsSnapshot;
  children: string;
}) {
  const openTasks = useTaskView(counts).lists.get(listId)?.openCount;
  return (
    <NavItem href={href} openTasks={openTasks}>
      {children}
    </NavItem>
  );
}
