import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireSession } from "@/modules/auth/service/session";
import { getTaggedTaskCount, getTaggedTasks } from "@/modules/tasks/service/task-pages";
import { loadLists } from "../../lists/load-lists";
import { loadTags } from "../load-tags";
import { TagTasks } from "../tag-tasks";

type Props = PageProps<"/app/tags/[tagId]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tagId } = await params;
  const tag = (await loadTags()).find(({ id }) => id === tagId);
  return { title: `${tag ? `#${tag.name}` : "Tag"} — Daybook` };
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={<TagPageSkeleton />}>
      <TagPage params={params} />
    </Suspense>
  );
}

async function TagPage({ params }: Pick<Props, "params">) {
  const { tagId } = await params;
  const [{ userId }, tags] = await Promise.all([requireSession(), loadTags()]);
  const tag = tags.find(({ id }) => id === tagId);
  if (!tag) notFound();
  const [overview, page, total] = await Promise.all([
    loadLists(),
    getTaggedTasks(userId, { tagId }),
    getTaggedTaskCount(userId, { tagId }),
  ]);
  // The tag was there a moment ago, so it was deleted since.
  if (!page.ok || !total.ok) notFound();
  return (
    <TagTasks
      key={tagId}
      tag={tag}
      tags={tags}
      overview={overview}
      snapshot={{ kind: "tag", tagId, page: { tasks: page.tasks, next: page.next }, count: total.count }}
    />
  );
}

function TagPageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-4 sm:px-6">
      <p className="sr-only">Loading tag…</p>
      <div aria-hidden="true" className="animate-pulse space-y-3 motion-reduce:animate-none">
        <div className="flex h-11 items-center">
          <div className="h-7 w-40 rounded-lg bg-surface-active" />
        </div>
        {[1, 2, 3].map((row) => (
          <div key={row} className="h-9 rounded-lg bg-surface-active" />
        ))}
      </div>
    </div>
  );
}
