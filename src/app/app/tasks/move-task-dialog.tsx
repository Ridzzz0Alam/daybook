"use client";

import { useId, useState } from "react";
import type { List, ListOverview } from "@/modules/lists/domain/lists";
import { Dialog } from "../shell/dialog";
import { findListIn, ListSelect } from "./task-parts";
import type { StoredTask } from "./store/task-state";

export function MoveTaskDialog({
  task,
  overview,
  onMove,
  onClose,
}: {
  task: StoredTask;
  overview: ListOverview;
  onMove: (list: List) => void;
  onClose: () => void;
}) {
  const selectId = useId();
  const [listId, setListId] = useState(task.listId);

  return (
    <Dialog
      title={`Move “${task.title}”`}
      action="Move"
      busy={false}
      error={null}
      onConfirm={() => {
        const list = findListIn(overview, listId);
        if (list && listId !== task.listId) onMove(list);
        else onClose();
      }}
      onClose={onClose}
    >
      <label htmlFor={selectId} className="block font-medium text-ink-primary">
        List
      </label>
      <ListSelect id={selectId} overview={overview} value={listId} onChange={setListId} />
    </Dialog>
  );
}
