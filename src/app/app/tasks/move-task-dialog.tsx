"use client";

import { useId, useState } from "react";
import type { List, ListOverview } from "@/modules/lists/domain/lists";
import { Dialog } from "../shell/dialog";
import { focusRing } from "../shell/styles";
import { findListIn, ListOptions } from "./task-parts";
import type { StoredTask } from "./task-state";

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
      <select
        id={selectId}
        value={listId}
        onChange={(event) => setListId(event.target.value)}
        className={`mt-2 h-11 w-full rounded-lg border border-border-control bg-surface-card px-3 text-ink-primary ${focusRing}`}
      >
        <ListOptions {...overview} />
      </select>
    </Dialog>
  );
}
