import { describe, expect, it } from "vitest";
import { NO_DATES } from "@/modules/tasks/domain/schedule";
import { receiveCompletedPage, receiveSnapshot } from "./receive";
import { completing } from "./repeat-state";
import {
  addingSubtask,
  addingTask,
  completedTasks,
  editing,
  moving,
  movingToList,
  openTasks,
  placeTask,
  removeTask,
  subtasksOf,
  tagging,
  taggedTasks,
  type TaskState,
} from "./task-state";
import { LIST, row, snapshot, stateWith, titles } from "./test-tasks";

const OTHER = "list-2";
const now = new Date("2026-01-02T00:00:00Z");

const countsOf = (state: TaskState, listId = LIST) => {
  const list = state.lists.get(listId);
  return [list?.openCount, list?.completedCount];
};

/** A state with an empty second list, and every completed task of the first loaded. */
const start = (...tasks: Parameters<typeof stateWith>[0]) => {
  const first = receiveCompletedPage(stateWith(tasks), LIST, undefined, { tasks: [], next: null });
  return receiveSnapshot(first, { ...snapshot([]), listId: OTHER });
};

const family = () =>
  addingSubtask("a", { id: "s2", title: "2" }).apply(
    addingSubtask("a", { id: "s1", title: "1" }).apply(start(row("a"), row("b"))),
  );

describe("adding", () => {
  it("puts each new task at the top, and counts it", () => {
    const one = addingTask(LIST, { id: "x", title: "X" }).apply(start(row("a")));
    const two = addingTask(LIST, { id: "y", title: "Y" }).apply(one);

    expect(titles(openTasks(two, LIST))).toBe("YXA");
    expect(countsOf(two)).toEqual([3, 0]);
  });

  it("puts new subtasks at the end of their parent, outside the list, and counts them there", () => {
    const state = family();

    expect(titles(subtasksOf(state, "a"))).toBe("12");
    expect(titles(openTasks(state, LIST))).toBe("AB");
    expect(countsOf(state)).toEqual([2, 0]);
    expect(state.tasks.get("a")).toMatchObject({ subtaskCount: 2, completedSubtaskCount: 0 });
  });
});

describe("dates", () => {
  const dates = { ...NO_DATES, dueDate: "2027-03-05", startDate: "2027-03-01" };
  const datesOf = (state: TaskState, id = "a") => {
    const { dueDate, dueAt, startDate, startAt, timeZone } = state.tasks.get(id) ?? row("?");
    return { dueDate, dueAt, startDate, startAt, timeZone };
  };

  it("replace all that the task had, and leave its place alone", () => {
    const before = stateWith([row("a", dates), row("b")]);
    const timed = { ...NO_DATES, dueAt: now, timeZone: "Europe/Budapest" };
    const state = editing("a", timed).apply(before);
    expect(datesOf(state)).toEqual(timed);
    expect(titles(openTasks(state, LIST))).toBe("AB");
    expect(datesOf(editing("a", NO_DATES).apply(before))).toEqual(NO_DATES);
  });

  it("stay when a task is completed, reopened, or moved in its list, to a column or to another list", () => {
    const changes = [
      completing("a", now),
      completing("a", null),
      moving("a", { place: "after", id: "b" }, "column-1"),
      movingToList("a", OTHER),
    ];
    let state = start(row("a", dates), row("b"));
    for (const change of changes) {
      state = change.apply(state);
      expect(datesOf(state)).toEqual(dates);
    }
  });
});

describe("completing", () => {
  it("moves a task between the open and the completed tasks, and back to its place", () => {
    const earlier = completing("a", new Date("2026-01-01T00:00:00Z")).apply(start(row("a"), row("b"), row("c")));
    const state = completing("b", now).apply(earlier);

    expect(titles(openTasks(state, LIST))).toBe("C");
    expect(titles(completedTasks(state, LIST))).toBe("BA");
    expect(countsOf(state)).toEqual([1, 2]);

    const reopened = completing("b", null).apply(state);
    expect(titles(openTasks(reopened, LIST))).toBe("BC");
    expect(countsOf(reopened)).toEqual([2, 1]);
  });

  it("shows tasks completed here before the first page of completed tasks is loaded", () => {
    const state = completing("a", now).apply(stateWith([row("a"), row("b")]));
    expect(titles(completedTasks(state, LIST))).toBe("A");
  });

  it("completes the open subtasks with their task, and does not reopen them", () => {
    const done = completing("a", now).apply(family());
    expect(subtasksOf(done, "a").every((task) => task.completedAt)).toBe(true);
    expect(done.tasks.get("a")).toMatchObject({ subtaskCount: 2, completedSubtaskCount: 2 });

    const reopened = completing("a", null).apply(done);
    expect(reopened.tasks.get("a")).toMatchObject({ completedAt: null, completedSubtaskCount: 2 });
  });

  it("counts a completed subtask, and leaves its task open when all are completed", () => {
    const one = completing("s1", now).apply(family());
    expect(one.tasks.get("a")).toMatchObject({ completedAt: null, completedSubtaskCount: 1 });

    const both = completing("s2", now).apply(one);
    expect(both.tasks.get("a")).toMatchObject({ completedAt: null, completedSubtaskCount: 2 });
  });
});

describe("moving to another list", () => {
  it("takes a task to the top with its subtasks, and counts it there", () => {
    const state = movingToList("b", OTHER).apply(movingToList("a", OTHER).apply(family()));

    expect(titles(openTasks(state, OTHER))).toBe("BA");
    expect(subtasksOf(state, "a").map((task) => task.listId)).toEqual([OTHER, OTHER]);
    expect(countsOf(state)).toEqual([0, 0]);
    expect(countsOf(state, OTHER)).toEqual([2, 0]);
  });
});

describe("moving within its order", () => {
  const abc = () => start(row("a"), row("b"), row("c"));

  it.each([
    ["a", "after", "b", "BAC"],
    ["c", "before", "b", "ACB"],
    ["c", "before", "a", "CAB"],
    ["a", "after", "c", "BCA"],
  ] as const)("puts %s %s %s", (id, place, neighbour, expected) => {
    const state = moving(id, { place, id: neighbour }).apply(abc());
    expect(titles(openTasks(state, LIST))).toBe(expected);
    expect(countsOf(state)).toEqual([3, 0]);
  });

  it("does not take the place of a completed task, which is not on the screen", () => {
    const state = moving("c", { place: "after", id: "a" }).apply(completing("b", now).apply(abc()));
    expect(titles(openTasks(state, LIST))).toBe("AC");
    expect(titles(openTasks(completing("b", null).apply(state), LIST))).toBe("ACB");
  });

  it("orders subtasks within their task, and does nothing with a neighbour from outside it", () => {
    const state = moving("s2", { place: "before", id: "s1" }).apply(family());
    expect(titles(subtasksOf(state, "a"))).toBe("21");
    for (const id of ["a", "b"]) expect(moving("s2", { place: "after", id }).apply(state)).toBe(state);
  });

  describe("when the list has more tasks than the browser knows", () => {
    const cursorOf = (state: TaskState) => state.lists.get(LIST)?.openNext;
    const partly = () =>
      receiveSnapshot({ tasks: new Map(), lists: new Map(), tags: new Map() }, {
        ...snapshot([], { openCount: 9 }),
        open: { tasks: [row("a"), row("b"), row("c")], next: { position: "ac", id: "c" } },
      });

    it("still shows a task moved after the last known one, wherever the server puts it", () => {
      const moved = moving("a", { place: "after", id: "c" }).apply(partly());
      expect(titles(openTasks(moved, LIST))).toBe("BCA");

      const placed = placeTask(moved, "a", "acV");
      expect(titles(openTasks(placed, LIST))).toBe("BCA");
      expect(cursorOf(placed)).toEqual({ position: "acV", id: "a" });
    });

    it("knows as much as before when the last known task moves up", () => {
      const moved = placeTask(moving("c", { place: "before", id: "a" }).apply(partly()), "c", "aZ");
      expect(titles(openTasks(moved, LIST))).toBe("CAB");
      expect(cursorOf(moved)).toEqual({ position: "ac", id: "c" });
    });
  });
});

describe("tagging", () => {
  const withTag = (state: TaskState) =>
    receiveSnapshot(state, { kind: "tag", tagId: "t", page: { tasks: [], next: null }, count: 0 });
  const countOf = (state: TaskState) => state.tags.get("t")?.count;

  it("shows tasks and subtasks of every list, the newest first, and counts them", () => {
    const state = ["a", "s1", "b"].reduce(
      (current, id) => tagging(id, "t", true).apply(current),
      withTag(movingToList("b", OTHER).apply(family())),
    );
    expect(taggedTasks(state, "t").map(({ id }) => id)).toEqual(["s1", "b", "a"]);
    expect(countOf(state)).toBe(3);

    const less = tagging("b", "t", false).apply(completing("a", now).apply(state));
    expect(taggedTasks(less, "t").map(({ id }) => id)).toEqual(["s1", "a"]);
    expect(countOf(less)).toBe(2);

    const removed = removeTask(less, "a");
    expect(taggedTasks(removed, "t")).toEqual([]);
    expect(countOf(removed)).toBe(0);
  });
});

it("edits what is given, takes the server's place, and removes a task with its subtasks", () => {
  const edited = editing("a", { title: "New", priority: 2 }).apply(family());
  expect(edited.tasks.get("a")).toMatchObject({ title: "New", priority: 2, position: "aa" });

  const placed = placeTask(edited, "a", "az");
  expect(openTasks(placed, LIST).map((task) => task.id)).toEqual(["b", "a"]);

  const removed = removeTask(placed, "a");
  expect([...removed.tasks.keys()]).toEqual(["b"]);
  expect(countsOf(removed)).toEqual([1, 0]);
});

it.each([
  ["adding a task", addingTask(LIST, { id: "x", title: "X" })],
  ["adding a subtask", addingSubtask("a", { id: "x", title: "X" })],
  ["completing", completing("a", now)],
  ["moving within the list", moving("a", { place: "after", id: "b" })],
  ["moving to another list", movingToList("a", OTHER)],
  ["adding a tag", tagging("a", "t", true)],
])("%s twice changes nothing more", (_name, change) => {
  const once = change.apply(family());
  expect(change.apply(once)).toBe(once);
});

it.each([
  ["editing", editing("gone", { title: "X" })],
  ["completing", completing("gone", now)],
  ["moving", moving("gone", { place: "after", id: "a" })],
  ["moving to another list", movingToList("gone", OTHER)],
  ["adding a tag to", tagging("gone", "t", true)],
  ["adding a subtask to", addingSubtask("gone", { id: "x", title: "X" })],
])("%s a task that is gone does nothing", (_name, change) => {
  const state = family();
  expect(change.apply(state)).toBe(state);
});
