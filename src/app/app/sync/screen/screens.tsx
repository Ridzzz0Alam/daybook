"use client";

import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import { type ReactNode, useEffect, useLayoutEffect, useState } from "react";
import { CalendarView } from "../../calendar/calendar-view";
import { SearchView } from "../../search/search-view";
import { NotHere } from "../../shell/not-here";
import { SettingsView } from "../../settings/settings-view";
import { TagTasks } from "../../tags/tag-tasks";
import { ListTasks } from "../../tasks/rows/list-tasks";
import type { Snapshot } from "../../tasks/store/receive";
import { useCopy } from "../../tasks/store/tasks-provider";
import { TrashView } from "../../trash/trash-view";
import type { Shown } from "./from-copy";

/** The copy has everything, so nothing comes along with a page. */
const NOTHING: Snapshot = { kind: "counts", open: {} };
const VERSION = "copy";

/** The id in the address of a list or a tag. */
const idIn = (path: string, kind: "lists" | "tags") => path.match(new RegExp(`^/app/${kind}/([^/]+)$`))?.[1];

/** The page for an address, and the name of it. Nothing for one that only the server has. */
function pageFor(path: string, { overview, tags }: Shown): { title: string; page: ReactNode; isMissing?: true } | null {
  const { inbox, lists } = overview;
  const listPage = (list: typeof inbox) => <ListTasks key={list.id} list={list} overview={overview} tags={tags} snapshot={NOTHING} />;
  if (path === "/app") return { title: inbox.name, page: listPage(inbox) };
  if (path === "/app/calendar") return { title: "Calendar", page: <CalendarView overview={overview} tags={tags} version={VERSION} /> };
  if (path === "/app/search") return { title: "Search", page: <SearchView overview={overview} tags={tags} version={VERSION} /> };
  if (path === "/app/trash") return { title: "Trash", page: <TrashView version={VERSION} /> };
  if (path === "/app/settings") return { title: "Settings", page: <SettingsView /> };
  const listId = idIn(path, "lists");
  if (listId) {
    const list = [inbox, ...lists].find(({ id }) => id === listId);
    return list ? { title: list.name, page: listPage(list) } : { title: "List", page: <NotHere what="list" />, isMissing: true };
  }
  const tagId = idIn(path, "tags");
  if (!tagId) return null;
  const tag = tags.find(({ id }) => id === tagId);
  if (!tag) return { title: "Tag", page: <NotHere what="tag" />, isMissing: true };
  const page = <TagTasks key={tag.id} tag={tag} tags={tags} overview={overview} snapshot={NOTHING} />;
  return { title: `#${tag.name}`, page };
}

/**
 * The page that the server sent or, once the user goes to another address with the copy on the device, the page for that. The page from the
 * server stays when the copy arrives: the user may be typing in it.
 */
export function Screens({ children }: { children: ReactNode }) {
  const copy = useCopy();
  const [path, setPath] = useState<string | null>(null);
  const found = copy && path !== null ? pageFor(path, copy) : null;
  return (
    <>
      {found ? found.page : children}
      {found ? <Title>{found.title}</Title> : null}
      {copy ? <WhichPage copy={copy} onChange={setPath} /> : null}
    </>
  );
}

/** The page in the frame, which has none from the server. The copy is there before this is. */
export function ScreenOfFrame() {
  const copy = useCopy();
  const pathname = usePathname();
  if (!copy) return null;
  const { title, page } = pageFor(pathname, copy) ?? { title: "Not found", page: <NotHere what="page" /> };
  return (
    <>
      {page}
      <Title>{title}</Title>
    </>
  );
}

/** Says which address needs a page of its own, or `null` if that is the one that the router has. */
function WhichPage({ copy, onChange }: { copy: Shown; onChange: (path: string | null) => void }) {
  const pathname = usePathname();
  // Going to an address through the browser's history changes the first and not the second.
  const loaded = ["/app", ...useSelectedLayoutSegments()].join("/");
  const path = pathname !== loaded || pageFor(pathname, copy)?.isMissing ? pathname : null;
  useLayoutEffect(() => onChange(path), [onChange, path]);
  return null;
}

/** The router knows only the title of the page that it loaded, and gets that back. */
function Title({ children }: { children: string }) {
  useEffect(() => {
    const before = document.title;
    const title = `${children} — Daybook`;
    document.title = title;
    return () => {
      if (document.title === title) document.title = before;
    };
  }, [children]);
  return null;
}
