"use client";

import { useState } from "react";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { useDatePicker } from "../dates/use-date-picker";
import { Failures } from "../tasks/failures";
import { MoveTaskDialog } from "../tasks/move-task-dialog";
import type { TagSnapshot } from "../tasks/receive";
import { TaskDetail } from "../tasks/task-detail";
import { findListIn } from "../tasks/task-parts";
import { TaskRows } from "../tasks/task-rows";
import { type StoredTask, taggedTasks } from "../tasks/task-state";
import { useTaskView } from "../tasks/tasks-provider";
import { useOpenTask } from "../tasks/use-open-task";
import { usePages } from "../tasks/use-pages";
import { useTaskChanges } from "../tasks/use-task-changes";
import { TagHeader } from "./tag-header";

/** The page of a tag: its tasks and subtasks from every list, and the open task beside them. */
export function TagTasks({
  tag,
  tags,
  overview,
  snapshot,
}: {
  tag: Tag;
  tags: Tag[];
  overview: ListOverview;
  snapshot: TagSnapshot;
}) {
  const view = useTaskView(snapshot);
  const scope = `tag:${tag.id}`;
  const changes = useTaskChanges(scope);
  const more = usePages(view, tag.id, "tagged");
  const { dateActions, datePicker } = useDatePicker(changes);
  const [moving, setMoving] = useState<StoredTask | null>(null);
  const { root, heading, openId, isCovered, openTask, openRow, closeTask, remove } = useOpenTask(view, scope);

  const tasks = taggedTasks(view, tag.id);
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
            actionsFor={(task) => [
              // A subtask is always in the list of its task.
              ...dateActions(task),
              ...(task.parentId ? [] : [{ label: "Move to list…", onSelect: () => setMoving(task) }]),
              { label: "Delete", onSelect: () => remove(task, tasks) },
            ]}
            onToggle={changes.setCompleted}
            onOpen={openRow}
          />
        )}
      </div>
      {openId ? (
        <TaskDetail
          key={openId}
          taskId={openId}
          view={view}
          overview={overview}
          tags={tags}
          listScope={scope}
          isCovering={isCovered}
          onOpen={openTask}
          onDelete={(task) => remove(task, tasks)}
          onClose={closeTask}
        />
      ) : null}
      {datePicker}
      {moving ? (
        <MoveTaskDialog
          task={moving}
          overview={overview}
          onMove={(list) => {
            setMoving(null);
            void changes.moveToList(moving, list);
          }}
          onClose={() => setMoving(null)}
        />
      ) : null}
    </div>
  );
}
