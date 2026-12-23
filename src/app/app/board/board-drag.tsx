"use client";

import {
  DragDropContext,
  type DraggableLocation,
  type DragStart,
  type DragUpdate,
  type DropResult,
  type ResponderProvided,
} from "@hello-pangea/dnd";
import { type ReactNode, type RefObject, useState } from "react";
import { dropTarget, insertTarget, type NeighbourTarget } from "../shell/neighbours";
import { HANDLE_INSTRUCTIONS, SENSORS } from "../tasks/reorder";
import type { ColumnState, StoredTask } from "../tasks/task-state";
import { showColumn } from "./geometry";
import { useEdgeScroll } from "./use-edge-scroll";

/** A column with its open tasks. `id` is `null` for "No column", and `state` is not there until the server sent it. */
export type BoardColumnData = {
  id: string | null;
  name: string;
  tasks: StoredTask[];
  total: number;
  state: ColumnState | undefined;
};

export type DropPlace = { columnId: string | null; index: number };

/**
 * Lets the user drag cards within and between columns, and tells a screen reader about it. `children` gets whether a card
 * is being dragged, and where it would go now.
 */
export function BoardDrag({
  columns,
  track,
  onMove,
  children,
}: {
  columns: BoardColumnData[];
  track: RefObject<HTMLDivElement | null>;
  /** Without a target, the column is empty and the task keeps its place in the list. */
  onMove: (task: StoredTask, target: NeighbourTarget | undefined, columnId: string | null) => void;
  children: (isDragging: boolean, place: DropPlace | null) => ReactNode;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [place, setPlace] = useState<DropPlace | null>(null);
  useEdgeScroll(track, isDragging, place === null);

  const columnAt = ({ droppableId }: DraggableLocation) => columns.find(({ id }) => String(id) === droppableId);
  const find = (id: string) => columns.flatMap(({ tasks }) => tasks).find((task) => task.id === id);
  const placeOf = (location: DraggableLocation): DropPlace | null => {
    const column = columnAt(location);
    return column ? { columnId: column.id, index: location.index } : null;
  };

  /** Such as "Doing, position 2 of 5". The name is left out in the column that the card came from. */
  function describe(source: DraggableLocation, location: DraggableLocation): string {
    const column = columnAt(location);
    const isHome = source.droppableId === location.droppableId;
    const total = (column?.total ?? 0) + (isHome ? 0 : 1);
    return `${isHome ? "" : `${column?.name}, `}position ${location.index + 1} of ${total}`;
  }

  function handleStart({ draggableId, source }: DragStart, { announce }: ResponderProvided) {
    setIsDragging(true);
    setPlace(placeOf(source));
    announce(
      `Picked up ${find(draggableId)?.title}. Position ${source.index + 1} of ${columnAt(source)?.total} in ${columnAt(source)?.name}. Use arrow keys to move, Space to drop, Escape to cancel.`,
    );
  }

  function handleUpdate({ draggableId, source, destination, mode }: DragUpdate, { announce }: ResponderProvided) {
    setPlace(destination ? placeOf(destination) : null);
    const title = find(draggableId)?.title;
    announce(destination ? `${title} moved to ${describe(source, destination)}.` : `${title} is outside the board.`);
    if (mode !== "SNAP" || !destination) return;
    const index = columns.findIndex(({ id }) => String(id) === destination.droppableId);
    // After the library is done with this move. It then places the card again.
    requestAnimationFrame(() => {
      if (track.current) showColumn(track.current, index);
    });
  }

  function handleEnd({ draggableId, source, destination, reason }: DropResult, { announce }: ResponderProvided) {
    setIsDragging(false);
    setPlace(null);
    const task = find(draggableId);
    if (!task) return;
    const column = destination && columnAt(destination);
    if (reason === "CANCEL" || !column) {
      announce(`Move cancelled. ${task.title} returned to position ${source.index + 1} in ${columnAt(source)?.name}.`);
      return;
    }
    announce(`Dropped ${task.title} at ${describe(source, destination)}.`);
    const ids = column.tasks.map(({ id }) => id);
    if (column.id === task.columnId) {
      const target = dropTarget(ids, task.id, destination.index);
      if (target) onMove(task, target, column.id);
    } else onMove(task, insertTarget(ids, destination.index) ?? undefined, column.id);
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
      {children(isDragging, place)}
    </DragDropContext>
  );
}
