"use client";

import { useId, useState } from "react";
import type { Column } from "@/modules/lists/domain/lists";
import { Dialog } from "../shell/dialog";
import { focusRing } from "../shell/styles";
import type { StoredTask } from "../tasks/store/task-state";
import { NO_COLUMN } from "./board";

/** The value of "No column" in a select, which only knows text. */
const NONE = "";

/** The columns of a list as options of a select. `columnFrom` reads the chosen one. */
export function ColumnOptions({ columns }: { columns: Column[] }) {
  return (
    <>
      <option value={NONE}>{NO_COLUMN.name}</option>
      {columns.map(({ id, name }) => (
        <option key={id} value={id}>
          {name}
        </option>
      ))}
    </>
  );
}

export const columnFrom = (columns: Column[], value: string) => columns.find(({ id }) => id === value) ?? NO_COLUMN;

/** A column that was deleted in another tab counts as none. */
export const columnValue = (columns: Column[], columnId: string | null) => columnFrom(columns, columnId ?? NONE).id ?? NONE;

export function MoveToColumnDialog({
  task,
  columns,
  onMove,
  onClose,
}: {
  task: StoredTask;
  columns: Column[];
  onMove: (column: { id: string | null; name: string }) => void;
  onClose: () => void;
}) {
  const selectId = useId();
  const [value, setValue] = useState(columnValue(columns, task.columnId));

  return (
    <Dialog
      title={`Move “${task.title}”`}
      action="Move"
      busy={false}
      error={null}
      onConfirm={() => {
        const column = columnFrom(columns, value);
        if (column.id === task.columnId) onClose();
        else onMove(column);
      }}
      onClose={onClose}
    >
      <label htmlFor={selectId} className="block font-medium text-ink-primary">
        Column
      </label>
      <select
        id={selectId}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className={`mt-2 h-11 w-full rounded-lg border border-border-control bg-surface-card px-3 text-ink-primary ${focusRing}`}
      >
        <ColumnOptions columns={columns} />
      </select>
    </Dialog>
  );
}
