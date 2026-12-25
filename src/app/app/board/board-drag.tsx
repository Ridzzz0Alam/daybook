"use client";

import { DragDropContext, type DraggableLocation, type ResponderProvided } from "@hello-pangea/dnd";
import { type ReactNode, type RefObject, useState } from "react";
import { dropTarget, insertTarget, type NeighbourTarget } from "../shell/neighbours";
import { HANDLE_INSTRUCTIONS, POINTER_SENSORS } from "../tasks/rows/reorder";
import type { ColumnState, StoredTask } from "../tasks/store/task-state";
import { placeOfCard, withCardAt } from "./key-moves";
import { useEdgeScroll } from "./use-edge-scroll";
import { useKeyMoves } from "./use-key-moves";

/** A column with its open tasks. `id` is `null` for "No column", and `state` is not there until the server sent it. */
export type BoardColumnData = {
  id: string | null;
  name: string;
  tasks: StoredTask[];
  total: number;
  /** After this many, there may be others in between that are not loaded yet. */
  knownCount: number;
  state: ColumnState | undefined;
};

export type DropPlace = { columnId: string | null; index: number };

export type BoardDragState = {
  isDragging: boolean;
  /** Where a card that is dragged by mouse or finger would go now. */
  place: DropPlace | null;
  /** The card that is being moved by keyboard. It is already at its new place in the columns. */
  liftedId: string | null;
};

/**
 * Lets the user move cards within and between columns, and tells a screen reader about it. The library does it for the
 * mouse and for fingers. `children` gets the columns to show.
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
  children: (columns: BoardColumnData[], drag: BoardDragState) => ReactNode;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [place, setPlace] = useState<DropPlace | null>(null);
  const [message, setMessage] = useState("");
  useEdgeScroll(track, isDragging, place === null);

  const columnOf = (id: string | null) => columns.find((column) => column.id === id);
  const find = (id: string) => columns.flatMap(({ tasks }) => tasks).find((task) => task.id === id);
  const placeAt = ({ droppableId, index }: DraggableLocation): DropPlace | null => {
    const column = columns.find(({ id }) => String(id) === droppableId);
    return column ? { columnId: column.id, index } : null;
  };

  /** Such as "Doing, position 2 of 5". The name is left out in the column that the card came from. */
  function describe(id: string, { columnId, index }: DropPlace): string {
    const column = columnOf(columnId);
    const isHome = placeOfCard(columns, id)?.columnId === columnId;
    const total = (column?.total ?? 0) + (isHome ? 0 : 1);
    return `${isHome ? "" : `${column?.name}, `}position ${index + 1} of ${total}`;
  }

  function lifted(id: string): string {
    const home = placeOfCard(columns, id);
    const column = home && columnOf(home.columnId);
    if (!column) return "";
    return `Picked up ${find(id)?.title}. Position ${home.index + 1} of ${column.total} in ${column.name}. Use arrow keys to move, Space to drop, Escape to cancel.`;
  }

  function moved(id: string, to: DropPlace | null): string {
    const title = find(id)?.title;
    return to ? `${title} moved to ${describe(id, to)}.` : `${title} is outside the board.`;
  }

  /** Moves the card, or leaves it where it is without a place to go to. */
  function drop(id: string, to: DropPlace | null): string {
    const task = find(id);
    const home = placeOfCard(columns, id);
    if (!task || !home) return "";
    const column = to && columnOf(to.columnId);
    if (!column) return `Move cancelled. ${task.title} returned to position ${home.index + 1} in ${columnOf(home.columnId)?.name}.`;
    const ids = column.tasks.map((other) => other.id);
    if (column.id === home.columnId) {
      const target = dropTarget(ids, id, to.index);
      if (target) onMove(task, target, column.id);
    } else onMove(task, insertTarget(ids, to.index) ?? undefined, column.id);
    return `Dropped ${task.title} at ${describe(id, to)}.`;
  }

  const card = useKeyMoves({
    columns,
    track,
    isOff: isDragging,
    onLift: ({ id }) => setMessage(lifted(id)),
    onMove: ({ id, place: to }) => setMessage(moved(id, to)),
    onDrop: ({ id, place: to }) => setMessage(drop(id, to)),
    onCancel: (id) => setMessage(drop(id, null)),
  });

  return (
    <DragDropContext
      enableDefaultSensors={false}
      sensors={POINTER_SENSORS}
      dragHandleUsageInstructions={HANDLE_INSTRUCTIONS}
      onDragStart={({ draggableId, source }, { announce }: ResponderProvided) => {
        setIsDragging(true);
        setPlace(placeAt(source));
        announce(lifted(draggableId));
      }}
      onDragUpdate={({ draggableId, destination }, { announce }) => {
        const to = destination && placeAt(destination);
        setPlace(to);
        announce(moved(draggableId, to));
      }}
      onDragEnd={({ draggableId, destination, reason }, { announce }) => {
        setIsDragging(false);
        setPlace(null);
        announce(drop(draggableId, reason === "DROP" && destination ? placeAt(destination) : null));
      }}
    >
      {children(card ? withCardAt(columns, card.id, card.place) : columns, {
        isDragging: isDragging || card !== null,
        place,
        liftedId: card?.id ?? null,
      })}
      <p aria-live="assertive" className="sr-only">
        {message}
      </p>
    </DragDropContext>
  );
}
