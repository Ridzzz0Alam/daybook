"use client";

import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { Failures } from "../tasks/failures";
import type { Snapshot } from "../tasks/store/receive";
import { findListIn } from "../tasks/task-parts";
import { TaskRows } from "../tasks/rows/task-rows";
import { taggedTasks } from "../tasks/store/task-state";
import { useFromCopy, useTaskView } from "../tasks/store/tasks-provider";
import { usePages } from "../tasks/store/use-pages";
import { useTaskPage } from "../tasks/use-task-page";
import { TagHeader } from "./tag-header";

/** The page of a tag: its tasks and subtasks from every list, and the open task beside them. */
export function TagTasks(props: {
  tag: Tag;
  tags: Tag[];
  overview: ListOverview;
  snapshot: Snapshot;
}) {
  const { tag, tags, overview, snapshot } = useFromCopy(props);
  const view = useTaskView(snapshot);
  const scope = `tag:${tag.id}`;
  const more = usePages(view, tag.id, "tagged");
  const tasks = taggedTasks(view, tag.id);
  const page = useTaskPage({ view, scope, overview, tags, rows: tasks });
  const { root, heading, openId, isCovered, openRow, changes, actionsFor, panels } = page;

  const total = more.status === "end" ? tasks.length : (view.tags.get(tag.id)?.count ?? 0);

  return (
    <div ref={root} className="flex h-[calc(100dvh-3.5rem)] lg:h-full">
      <div inert={isCovered} className="mx-auto flex max-w-3xl min-w-0 flex-1 flex-col px-4 pt-4 sm:px-6">
        <TagHeader tag={tag} headingRef={heading} />
        <div className="mb-2">
          <Failures failures={view.failures} scope={scope} />
        </div>
        {tasks.length === 0 && more.status === "end" ? (
          <div className="py-16 text-center text-sm">
            <p className="break-words">No tasks with #{tag.name}.</p>
            <p className="mt-1 text-ink-secondary">Add this tag from any task’s details.</p>
          </div>
        ) : (
          <TaskRows
            label="Tasks with this tag"
            tasks={tasks}
            total={total}
            more={more}
            className=""
            tags={tags.filter(({ id }) => id !== tag.id)}
            listNameOf={(task) => findListIn(overview, task.listId)?.name}
            openId={openId}
            actionsFor={actionsFor}
            onToggle={changes.setCompleted}
            onOpen={openRow}
          />
        )}
      </div>
      {panels}
    </div>
  );
}
