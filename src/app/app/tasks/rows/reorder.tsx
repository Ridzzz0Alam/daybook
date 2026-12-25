"use client";

import {
  DragDropContext,
  type DraggableProvidedDragHandleProps,
  type DragStart,
  type DragUpdate,
  type DropResult,
  type ResponderProvided,
  useMouseSensor,
  useTouchSensor,
} from "@hello-pangea/dnd";
import { type ReactNode, useState } from "react";
import { GripIcon } from "../../shell/icons";
import { dropTarget, type NeighbourTarget } from "../../shell/neighbours";
import { insetFocusRing } from "../../shell/styles";
import type { StoredTask } from "../store/task-state";
import { useDetachedTouches } from "./use-detached-touches";
import { useKeySensor } from "./use-key-sensor";

/** For dragging by mouse and by finger. */
export const POINTER_SENSORS = [useMouseSensor, useTouchSensor, useDetachedTouches];
const SENSORS = [...POINTER_SENSORS, useKeySensor];

export const HANDLE_INSTRUCTIONS =
  "Press Space to pick up. Then use the arrow keys to move, Space or Enter to drop, and Escape to cancel.";

/** For a row that can be dragged. The library writes its animations inline, so shortening them needs `!`. */
export const draggableRow = "motion-reduce:duration-[1ms]!";

/** Goes with `data-lifted` on the row, which keeps its handle visible. */
export const liftedRow = "rounded-lg bg-surface-card opacity-95 shadow-md ring-2 ring-focus-ring";

/**
 * Lets the user drag `tasks` into another order, and tells a screen reader about it. `children` gets the index where
 * the task would go now, or `null`.
 */
export function Reorder({
  tasks,
  total,
  onMove,
  children,
}: {
  tasks: StoredTask[];
  /** How many there are, also those that are not loaded yet. */
  total: number;
  onMove: (task: StoredTask, target: NeighbourTarget) => void;
  children: (dropIndex: number | null) => ReactNode;
}) {
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const find = (id: string) => tasks.find((task) => task.id === id);
  const place = (index: number) => `position ${index + 1} of ${total}`;

  function handleStart({ draggableId, source }: DragStart, { announce }: ResponderProvided) {
    setDropIndex(source.index);
    announce(
      `Picked up ${find(draggableId)?.title}. Position ${source.index + 1} of ${total}. Use arrow keys to move, Space to drop, Escape to cancel.`,
    );
  }

  function handleUpdate({ draggableId, destination }: DragUpdate, { announce }: ResponderProvided) {
    setDropIndex(destination?.index ?? null);
    const title = find(draggableId)?.title;
    announce(destination ? `${title} moved to ${place(destination.index)}.` : `${title} is outside the list.`);
  }

  function handleEnd({ draggableId, source, destination, reason }: DropResult, { announce }: ResponderProvided) {
    setDropIndex(null);
    const task = find(draggableId);
    if (!task) return;
    if (reason === "CANCEL" || !destination) {
      announce(`Move cancelled. ${task.title} returned to position ${source.index + 1}.`);
      return;
    }
    announce(`Dropped ${task.title} at ${place(destination.index)}.`);
    const target = dropTarget(
      tasks.map(({ id }) => id),
      task.id,
      destination.index,
    );
    if (target) onMove(task, target);
  }

  return (
    <DragDropContext
      enableDefaultSensors={false}
      sensors={SENSORS}
      dragHandleUsageInstructions={HANDLE_INSTRUCTIONS}
      onDragStart={handleStart}
      onDragUpdate={handleUpdate}
      onDragEnd={handleEnd}
    >
      {children(dropIndex)}
    </DragDropContext>
  );
}

/** For the list while something is dragged: the rows below the pointer do not react to it. */
export const draggingOver = "pointer-events-none";

/** Not a `<button>`: the library does not start a drag from one, and pressing it does nothing else. */
export function DragHandle({
  title,
  handleProps,
}: {
  title: string;
  handleProps: DraggableProvidedDragHandleProps | null;
}) {
  return (
    <span
      {...handleProps}
      aria-label={`Reorder ${title}`}
      aria-roledescription="draggable"
      className={`flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-secondary opacity-0 group-hover/row:opacity-100 in-data-lifted:opacity-100 focus-visible:opacity-100 pointer-coarse:size-10 pointer-coarse:opacity-100 ${insetFocusRing}`}
    >
      <GripIcon />
    </span>
  );
}

/** The line in the gap where the task will go. `rowHeight` is a CSS length. */
export function DropLine({ index, rowHeight }: { index: number | null; rowHeight: string }) {
  if (index === null) return null;
  return (
    <li
      aria-hidden="true"
      data-drop-line
      className="pointer-events-none absolute inset-x-0 h-0.5 bg-accent-primary"
      style={{ top: `calc(${index} * ${rowHeight})` }}
    />
  );
}
