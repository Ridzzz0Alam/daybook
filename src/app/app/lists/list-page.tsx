import { notFound } from "next/navigation";
import { requireSession } from "@/modules/auth/service/session";
import type { List, ListOverview } from "@/modules/lists/domain/lists";
import { getBoard } from "@/modules/tasks/service/board";
import { getCompletedTaskCount, getOpenTasks } from "@/modules/tasks/service/task-pages";
import { loadTags } from "../tags/load-tags";
import { ListTasks } from "../tasks/rows/list-tasks";
import type { BoardSnapshot, ListSnapshot } from "../tasks/store/receive";
import { loadOpenCounts } from "./load-lists";

/** The first tasks of a list, for the view that it shows as. */
async function loadSnapshot(
  userId: string,
  { id: listId, view }: List,
  { columns }: ListOverview,
): Promise<ListSnapshot | BoardSnapshot> {
  const [board, open, completed, openCounts] = await Promise.all([
    view === "board" ? getBoard(userId, { listId }) : undefined,
    view === "list" ? getOpenTasks(userId, { listId }) : undefined,
    getCompletedTaskCount(userId, { listId }),
    loadOpenCounts(),
  ]);
  // The list was there a moment ago, so it was deleted since.
  if (!completed.ok) notFound();
  const counts = { listId, openCount: openCounts[listId] ?? 0, completedCount: completed.count };
  if (board?.ok) {
    const own = columns.filter((column) => column.listId === listId);
    return { ...counts, kind: "board", columnIds: [null, ...own.map(({ id }) => id)], columns: board.columns };
  }
  if (open?.ok) return { ...counts, kind: "list", open: { tasks: open.tasks, next: open.next } };
  notFound();
}

/** The page of a list, the Inbox included, with its first tasks. */
export async function ListPage({ list, overview }: { list: List; overview: ListOverview }) {
  const { userId } = await requireSession();
  const [snapshot, tags] = await Promise.all([loadSnapshot(userId, list, overview), loadTags()]);
  return (
    <ListTasks
      key={list.id}
      list={list}
      overview={overview}
      tags={tags}
      snapshot={snapshot}
    />
  );
}

export function ListPageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-4 sm:px-6">
      <p className="sr-only">Loading list…</p>
      <div aria-hidden="true" className="animate-pulse space-y-3 motion-reduce:animate-none">
        <div className="flex h-11 items-center">
          <div className="h-7 w-40 rounded-lg bg-surface-active" />
        </div>
        <div className="h-11 rounded-lg bg-surface-active" />
        {[1, 2, 3].map((row) => (
          <div key={row} className="h-9 rounded-lg bg-surface-active" />
        ))}
      </div>
    </div>
  );
}
