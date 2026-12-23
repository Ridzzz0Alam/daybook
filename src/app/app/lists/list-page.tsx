import { notFound } from "next/navigation";
import { requireSession } from "@/modules/auth/service/session";
import type { List, ListOverview } from "@/modules/lists/domain/lists";
import { getCompletedTaskCount, getOpenTasks } from "@/modules/tasks/service/task-pages";
import { loadTags } from "../tags/load-tags";
import { ListTasks } from "../tasks/list-tasks";
import { loadOpenCounts } from "./load-lists";

/** The page of a list, the Inbox included, with its first tasks. */
export async function ListPage({ list, overview }: { list: List; overview: ListOverview }) {
  const { userId } = await requireSession();
  const [open, completed, openCounts, tags] = await Promise.all([
    getOpenTasks(userId, { listId: list.id }),
    getCompletedTaskCount(userId, { listId: list.id }),
    loadOpenCounts(),
    loadTags(),
  ]);
  // The list was there a moment ago, so it was deleted since.
  if (!open.ok || !completed.ok) notFound();
  return (
    <ListTasks
      key={list.id}
      list={list}
      overview={overview}
      tags={tags}
      snapshot={{
        kind: "list",
        listId: list.id,
        open: { tasks: open.tasks, next: open.next },
        openCount: openCounts[list.id] ?? 0,
        completedCount: completed.count,
      }}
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
