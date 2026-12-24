import { describe, expect, it } from "vitest";
import { type BoardSnapshot, receiveColumnPage, receiveSnapshot } from "./receive";
import { completing } from "./repeat-state";
import {
  addingTask,
  columnTasks,
  deleting,
  moving,
  movingToList,
  tagging,
  openTasks,
  placeTask,
  type TaskState,
} from "./task-state";
import { LIST, row, snapshot, stateWith, titles } from "./test-tasks";

const at = (id: string) => ({ position: `a${id}`, id });
const card = (id: string, columnId: string | null = null) => row(id, { columnId });

/** "No column" with a and c, the column "x" with b and d, and the empty column "y". */
const board = (extra: Partial<BoardSnapshot> = {}): BoardSnapshot => ({
  kind: "board",
  listId: LIST,
  columnIds: [null, "x", "y"],
  columns: [
    { columnId: null, count: 2, tasks: [card("a"), card("c")], next: null },
    { columnId: "x", count: 2, tasks: [card("b", "x"), card("d", "x")], next: null },
  ],
  openCount: 4,
  completedCount: 0,
  ...extra,
});
const EMPTY: TaskState = { tasks: new Map(), lists: new Map(), tags: new Map() };
const start = () => receiveSnapshot(EMPTY, board());

/** The cards of each column with its count, such as "AC2 BD2 0". */
const shown = (state: TaskState, ids: (string | null)[] = [null, "x", "y"]) =>
  ids
    .map((id) => titles(columnTasks(state, LIST, id)) + String(state.lists.get(LIST)?.columns?.get(id)?.count))
    .join(" ");

/** Column "x" with 5 tasks, of which b and d are loaded. */
const partly = () =>
  receiveSnapshot(EMPTY, board({ columns: [{ columnId: "x", count: 5, tasks: [card("b", "x"), card("d", "x")], next: at("d") }] }));

describe("changes on a board", () => {
  it("keeps the tags of a card that changes column, and the counts of those tags", () => {
    const tagged = tagging("a", "t", true).apply({ ...start(), tags: new Map([["t", { count: 0, next: null }]]) });
    const moved = moving("a", { place: "after", id: "b" }, "x").apply(tagged);
    expect(moved.tasks.get("a")).toMatchObject({ columnId: "x", tagIds: ["t"] });
    expect(moved.tags.get("t")?.count).toBe(1);
    expect(shown(moved)).toBe("C1 BAD3 0");
  });

  it.each([
    ["moves a card to another column, next to another card", moving("a", { place: "after", id: "b" }, "x"), "C1 BAD3 0"],
    ["moves a card to an empty column, at its place in the list", moving("b", undefined, "y"), "AC2 D1 B1"],
    ["moves a card out of its column", moving("b", { place: "before", id: "a" }, null), "BAC3 D1 0"],
    ["moves a card within its column", moving("d", { place: "before", id: "b" }, "x"), "AC2 DB2 0"],
    ["adds a card at the end of a column", addingTask(LIST, { id: "n", title: "N" }, "x"), "AC2 BDN3 0"],
    ["completes a card", completing("b", new Date()), "AC2 D1 0"],
    ["deletes a card", deleting("a"), "C1 BD2 0"],
    ["moves a card to another list", movingToList("b", "other"), "AC2 D1 0"],
  ])("%s, once", (_what, change, expected) => {
    const once = change.apply(start());
    expect(shown(once)).toBe(expected);
    expect(change.apply(once)).toEqual(once);
  });

  it("keeps the place of a card that only changes column", () => {
    const state = moving("b", undefined, "y").apply(start());
    expect(state.tasks.get("b")).toMatchObject({ columnId: "y", position: "ab" });
  });

  it("puts a reopened task back in its column, and takes one that moved to another list out of it", () => {
    const done = completing("b", new Date()).apply(start());
    expect(shown(completing("b", null).apply(done))).toBe("AC2 BD2 0");
    expect(movingToList("b", "other").apply(start()).tasks.get("b")?.columnId).toBeNull();
  });
});

describe("pages of a column", () => {
  it("shows a task added at the end before the pages in between, which then fill the gap", () => {
    const added = placeTask(addingTask(LIST, { id: "n", title: "N" }, "x").apply(partly()), "n", "az");
    expect(shown(added, ["x"])).toBe("BDN6");

    const page = { tasks: [card("e", "x"), card("f", "x")], next: at("f") };
    const more = receiveColumnPage(added, LIST, "x", at("d"), page);
    expect(shown(more, ["x"])).toBe("BDEFN6");
    const all = receiveColumnPage(more, LIST, "x", at("f"), { tasks: [card("g", "x"), row("n", { columnId: "x", position: "az" })], next: null });
    expect(shown(all, ["x"])).toBe("BDEFGN6");
    expect(all.lists.get(LIST)?.columns?.get("x")?.next).toBeNull();
  });

  it("does not take a task of another column for one that is gone", () => {
    const state = receiveColumnPage(start(), LIST, "x", undefined, { tasks: [card("b", "x")], next: null });
    expect(shown(state)).toBe("AC2 B2 0");
  });
});

describe("a new snapshot of a board", () => {
  const withoutX = board({
    columnIds: [null, "y"],
    columns: [{ columnId: null, count: 4, tasks: ["a", "b", "c", "d"].map((id) => card(id)), next: null }],
  });

  it("moves the tasks of a deleted column to none, completed ones too, also right after another change", () => {
    const before = completing("d", new Date()).apply(start());
    const state = receiveSnapshot(before, withoutX, ({ id }) => id === "d");
    expect(shown(state, [null, "y"])).toBe("ABC4 0");
    expect(state.tasks.get("d")).toMatchObject({ columnId: null, completedAt: expect.any(Date) });
    expect(state.lists.get(LIST)?.columns?.has("x")).toBe(false);
  });

  it("loads the rest of a deleted column again, though all of the first column was known", () => {
    const state = receiveSnapshot(start(), board({ columnIds: [null], columns: [{ columnId: null, count: 90, tasks: [card("a"), card("b")], next: at("b") }] }));
    expect(state.lists.get(LIST)?.columns?.get(null)).toEqual({ count: 90, next: at("b") });
  });

  it("keeps a change made just now, and the counts with it", () => {
    const moved = moving("a", { place: "after", id: "b" }, "x").apply(start());
    expect(shown(receiveSnapshot(moved, board(), ({ id }) => id === "a"))).toBe("C1 BAD3 0");
  });
});

describe("between list and board", () => {
  it("does not take the list for known up to a card that is further down", () => {
    const list = receiveSnapshot(EMPTY, { ...snapshot([], { openCount: 9 }), open: { tasks: [card("a"), card("b")], next: at("b") } });
    const both = receiveSnapshot(list, board({
      columns: [
        { columnId: null, count: 2, tasks: [card("a"), card("b")], next: null },
        { columnId: "x", count: 1, tasks: [card("m", "x")], next: null },
      ],
    }));
    const state = moving("a", { place: "after", id: "m" }, "x").apply(both);
    expect(state.lists.get(LIST)?.openNext).toEqual(at("b"));
    expect(titles(openTasks(state, LIST))).toBe("B");
  });

  it("keeps the columns of a list whose tasks come in as a list", () => {
    expect(titles(columnTasks(stateWith([card("a"), card("b", "x")]), LIST, "x"))).toBe("B");
  });
});
