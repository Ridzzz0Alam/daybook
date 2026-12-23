import { describe, expect, it } from "vitest";
import { receiveCompletedPage, receiveSnapshot } from "./receive";
import {
  addingSubtask,
  addingTask,
  completedTasks,
  completing,
  editing,
  movingToList,
  openTasks,
  placeTask,
  removeTask,
  subtasksOf,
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
  ["moving", movingToList("a", OTHER)],
])("%s twice changes nothing more", (_name, change) => {
  const once = change.apply(family());
  expect(change.apply(once)).toBe(once);
});

it.each([
  ["editing", editing("gone", { title: "X" })],
  ["completing", completing("gone", now)],
  ["moving", movingToList("gone", OTHER)],
  ["adding a subtask to", addingSubtask("gone", { id: "x", title: "X" })],
])("%s a task that is gone does nothing", (_name, change) => {
  const state = family();
  expect(change.apply(state)).toBe(state);
});
