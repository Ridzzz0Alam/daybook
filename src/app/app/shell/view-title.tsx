"use client";

import { usePathname } from "next/navigation";
import type { List } from "@/modules/lists/domain/lists";

/** The name of the open page, for the bar on small screens. */
export function ViewTitle({ lists }: { lists: List[] }) {
  const pathname = usePathname();
  if (pathname === "/app") return "Inbox";
  if (pathname === "/app/search") return "Search";
  if (pathname === "/app/settings") return "Settings";
  if (pathname === "/app/trash") return "Trash";
  return lists.find((list) => pathname === `/app/lists/${list.id}`)?.name ?? "Daybook";
}
