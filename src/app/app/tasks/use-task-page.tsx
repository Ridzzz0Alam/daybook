"use client";

import { type ReactNode, useState } from "react";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { useDatePicker } from "../dates/use-date-picker";
import type { MenuAction } from "../shell/action-menu";
import { MoveTaskDialog } from "./move-task-dialog";
import { TaskDetail } from "./task-detail";
import type { StoredTask } from "./task-state";
import type { TaskView } from "./task-store";
import { useOpenTask } from "./use-open-task";
import { useTaskChanges } from "./use-task-changes";

/**
 * What the pages with tasks from many lists share: the menu of each row, and what it opens. `rows` are the tasks on the
 * page from top to bottom, each of them once. `panels` go after the rows, inside `root`.
 */
export function useTaskPage({
  view,
  scope,
  overview,
  tags,
  rows,
}: {
  view: TaskView;
  scope: string;
  overview: ListOverview;
  tags: Tag[];
  rows: StoredTask[];
}) {
  const changes = useTaskChanges(scope);
  const { openTask, closeTask, remove, ...page } = useOpenTask(view, scope);
  const { openId, isCovered, focusRow } = page;
  const { dateActions, datePicker } = useDatePicker(changes, (task) => focusRow([task.id], "menu"));
  const [moving, setMoving] = useState<StoredTask | null>(null);

  const actionsFor = (task: StoredTask): MenuAction[] => [
    ...dateActions(task),
    // A subtask is always in the list of its task.
    ...(task.parentId ? [] : [{ label: "Move to list…", onSelect: () => setMoving(task) }]),
    { label: "Delete", onSelect: () => remove(task, rows) },
  ];

  const panels: ReactNode = (
    <>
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
          onDelete={(task) => remove(task, rows)}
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
    </>
  );

  return { ...page, changes, actionsFor, panels };
}
