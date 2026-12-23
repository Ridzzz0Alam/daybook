import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ListPage, ListPageSkeleton } from "../list-page";
import { loadLists } from "../load-lists";

type Props = PageProps<"/app/lists/[listId]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { listId } = await params;
  const { lists } = await loadLists();
  const list = lists.find(({ id }) => id === listId);
  return { title: `${list?.name ?? "List"} — Daybook` };
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<ListPageSkeleton />}>
      <UserList params={params} />
    </Suspense>
  );
}

async function UserList({ params }: Pick<Props, "params">) {
  const { listId } = await params;
  const overview = await loadLists();
  const { inbox, lists } = overview;
  if (listId === inbox.id) redirect("/app");
  const list = lists.find(({ id }) => id === listId);
  if (!list) notFound();
  return <ListPage list={list} overview={overview} />;
}
