import type { BoardColumnData, DropPlace } from "./board-drag";

export const MOVE_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] as const;
export type MoveKey = (typeof MOVE_KEYS)[number];

/** Where a card is now, or `null` if it is not on the board. */
export function placeOfCard(columns: BoardColumnData[], id: string): DropPlace | null {
  for (const column of columns) {
    const index = column.tasks.findIndex((task) => task.id === id);
    if (index !== -1) return { columnId: column.id, index };
  }
  return null;
}

/** The board as it is with a card at another place. The index of a place does not count the card itself. */
export function withCardAt(columns: BoardColumnData[], id: string, place: DropPlace): BoardColumnData[] {
  const task = columns.flatMap(({ tasks }) => tasks).find((other) => other.id === id);
  if (!task) return columns;
  return withoutCard(columns, id).map((column) =>
    column.id !== place.columnId
      ? column
      : {
          ...column,
          tasks: column.tasks.toSpliced(place.index, 0, task),
          total: column.total + 1,
          knownCount: column.knownCount + (place.index <= column.knownCount ? 1 : 0),
        },
  );
}

/**
 * Where an arrow key takes a card. Left and right keep its height on the board, or go to the end of a shorter column.
 * It cannot go past the loaded cards of a column, nor to a column that is still loading.
 */
export function nextPlace(columns: BoardColumnData[], id: string, place: DropPlace, key: MoveKey): DropPlace {
  const others = withoutCard(columns, id);
  const at = others.findIndex((column) => column.id === place.columnId);
  if (key === "ArrowUp") return place.index > 0 ? { ...place, index: place.index - 1 } : place;
  if (key === "ArrowDown") {
    return place.index < (others[at]?.knownCount ?? 0) ? { ...place, index: place.index + 1 } : place;
  }
  const target = others[at + (key === "ArrowLeft" ? -1 : 1)];
  return target?.state ? { columnId: target.id, index: Math.min(place.index, target.knownCount) } : place;
}

function withoutCard(columns: BoardColumnData[], id: string): BoardColumnData[] {
  return columns.map((column) => {
    const index = column.tasks.findIndex((task) => task.id === id);
    if (index === -1) return column;
    return {
      ...column,
      tasks: column.tasks.toSpliced(index, 1),
      total: column.total - 1,
      knownCount: column.knownCount - (index < column.knownCount ? 1 : 0),
    };
  });
}
