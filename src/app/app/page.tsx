import type { Metadata } from "next";
import { Suspense } from "react";
import { ListPage, ListPageSkeleton } from "./lists/list-page";
import { loadLists } from "./lists/load-lists";

export const metadata: Metadata = {
  title: "Inbox — Daybook",
};

export default function InboxPage() {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <Inbox />
    </Suspense>
  );
}

async function Inbox() {
  const overview = await loadLists();
  return <ListPage list={overview.inbox} overview={overview} />;
}
