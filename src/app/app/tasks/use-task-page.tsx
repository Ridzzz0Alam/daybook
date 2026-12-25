"use client";

import { type ReactNode, useState } from "react";
import type { ListOverview } from "@/modules/lists/domain/lists";
import type { Tag } from "@/modules/tags/domain/tags";
import { useDatePicker } from "../dates/use-date-picker";
import { useDeleteDialog } from "../repeats/use-delete-dialog";
import { useRepeatDialog } from "../repeats/use-repeat-dialog";
import type { MenuAction } from "../shell/action-menu";
import { MoveTaskDialog } from "./move-task-dialog";
import { rowKey } from "./store/repeat-state";
import { TaskDetail } from "./detail/task-detail";
import type { StoredTask } from "./store/task-state";
import type { TaskView } from "./store/task-store";
import { useOpenTask } from "./detail/use-open-task";
import { useTaskChanges } from "./actions/use-task-changes";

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
  const { openId, openOn, openKey, isCovered, focusRow, passRow } = page;
  const { dateActions, datePicker } = useDatePicker(changes, (task) => focusRow([task.id], "menu"));
  const { repeatActions, repeatDialog } = useRepeatDialog(changes, {
    onSkip: (task) => passRow(task, rows, "menu", () => changes.skipOccurrence(task)),
    onFocusLost: (task) => focusRow([rowKey(task), task.id], "menu"),
  });
  const { deleteAction, askDelete, deleteDialog } = useDeleteDialog(changes, {
    onPass: (task, change) => passRow(task, rows, "menu", change),
    onDelete: (task) => remove(task, rows),
  });
  const [moving, setMoving] = useState<StoredTask | null>(null);

  const actionsFor = (task: StoredTask): MenuAction[] => [
    ...dateActions(task),
    ...repeatActions(task),
    // A subtask is always in the list of its task.
    ...(task.parentId ? [] : [{ label: "Move to list…", onSelect: () => setMoving(task) }]),
    deleteAction(task),
  ];

  const panels: ReactNode = (
    <>
      {openId ? (
        <TaskDetail
          key={openKey}
          taskId={openId}
          on={openOn}
          view={view}
          overview={overview}
          tags={tags}
          listScope={scope}
          isCovering={isCovered}
          onOpen={openTask}
          onDelete={askDelete}
          onClose={closeTask}
        />
      ) : null}
      {datePicker}
      {repeatDialog}
      {deleteDialog}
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
