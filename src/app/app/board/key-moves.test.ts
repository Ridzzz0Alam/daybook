import { describe, expect, it } from "vitest";
import type { StoredTask } from "../tasks/store/task-state";
import type { BoardColumnData } from "./board-drag";
import { nextPlace, placeOfCard, withCardAt } from "./key-moves";

function column(id: string | null, ids: string, { unloaded = 0, isLoading = false } = {}): BoardColumnData {
  const tasks = [...ids].map((task) => ({ id: task }) as StoredTask);
  const total = tasks.length + unloaded;
  return {
    id,
    name: String(id),
    tasks,
    total,
    knownCount: tasks.length,
    state: isLoading ? undefined : { count: total, next: null },
  };
}

const BOARD = [column(null, "abc"), column("doing", "d"), column("empty", "")];
const idsIn = (columns: BoardColumnData[]) => columns.map(({ tasks }) => tasks.map(({ id }) => id).join(""));

describe("nextPlace", () => {
  it("moves up and down within the column, and stops at its ends", () => {
    const at = (index: number) => ({ columnId: null, index });
    expect(nextPlace(BOARD, "a", at(0), "ArrowUp")).toEqual(at(0));
    expect(nextPlace(BOARD, "a", at(0), "ArrowDown")).toEqual(at(1));
    expect(nextPlace(BOARD, "a", at(2), "ArrowDown")).toEqual(at(2));
    expect(nextPlace(BOARD, "a", at(2), "ArrowUp")).toEqual(at(1));
  });

  it("goes to the same height in the next column, or to its end, and stops at the sides", () => {
    expect(nextPlace(BOARD, "c", { columnId: null, index: 2 }, "ArrowRight")).toEqual({ columnId: "doing", index: 1 });
    expect(nextPlace(BOARD, "c", { columnId: "doing", index: 1 }, "ArrowRight")).toEqual({ columnId: "empty", index: 0 });
    expect(nextPlace(BOARD, "c", { columnId: "empty", index: 0 }, "ArrowRight")).toEqual({ columnId: "empty", index: 0 });
    expect(nextPlace(BOARD, "c", { columnId: null, index: 2 }, "ArrowLeft")).toEqual({ columnId: null, index: 2 });
  });

  it("does not go past the loaded cards, nor to a column that is loading", () => {
    const board = [column(null, "abc"), column("long", "de", { unloaded: 50 }), column("loading", "", { isLoading: true })];
    expect(nextPlace(board, "c", { columnId: null, index: 2 }, "ArrowRight")).toEqual({ columnId: "long", index: 2 });
    expect(nextPlace(board, "c", { columnId: "long", index: 2 }, "ArrowDown")).toEqual({ columnId: "long", index: 2 });
    expect(nextPlace(board, "c", { columnId: "long", index: 2 }, "ArrowRight")).toEqual({ columnId: "long", index: 2 });
  });
});

describe("withCardAt", () => {
  it("shows the card at its new place, and counts it there", () => {
    const moved = withCardAt(BOARD, "a", { columnId: "doing", index: 1 });
    expect(idsIn(moved)).toEqual(["bc", "da", ""]);
    expect(moved.map(({ total }) => total)).toEqual([2, 2, 0]);
    expect(moved.map(({ knownCount }) => knownCount)).toEqual([2, 2, 0]);
    expect(placeOfCard(moved, "a")).toEqual({ columnId: "doing", index: 1 });
  });

  it("moves within a column, and leaves the board alone without the card", () => {
    expect(idsIn(withCardAt(BOARD, "a", { columnId: null, index: 2 }))).toEqual(["bca", "d", ""]);
    expect(withCardAt(BOARD, "gone", { columnId: null, index: 0 })).toBe(BOARD);
    expect(placeOfCard(BOARD, "gone")).toBeNull();
  });
});
