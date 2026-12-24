"use client";

import { usePathname } from "next/navigation";
import type { List } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";

/** The name of the open page, for the bar on small screens. */
export function ViewTitle({ lists, tags }: { lists: List[]; tags: Tag[] }) {
  const pathname = usePathname();
  if (pathname === "/app") return "Inbox";
  if (pathname === "/app/calendar") return "Calendar";
  if (pathname === "/app/search") return "Search";
  if (pathname === "/app/settings") return "Settings";
  if (pathname === "/app/trash") return "Trash";
  const tag = tags.find(({ id }) => pathname === `/app/tags/${id}`);
  if (tag) return `#${tag.name}`;
  return lists.find((list) => pathname === `/app/lists/${list.id}`)?.name ?? "Daybook";
}
