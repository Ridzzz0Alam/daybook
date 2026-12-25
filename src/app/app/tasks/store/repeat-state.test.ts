import { beforeEach, describe, expect, it } from "vitest";
import type { ListedTask } from "@/modules/tasks/domain/tasks";
import { allDay, BUDAPEST, on, stored } from "@/modules/tasks/domain/repeat-test-data";
import {
  beforePassing,
  changingRule,
  completing,
  isCompleting,
  isOpenRow,
  knownRepeat,
  occurrenceOf,
  passing,
  restoring,
  rowKey,
  stoppingRepeat,
} from "./repeat-state";
import type { SaveResult } from "../actions/save-result";
import { completedTasks, openTasks, type StoredTask, taggedTasks, type TaskState } from "./task-state";
import { TaskStore } from "./task-store";
import { LIST, row, snapshot, stateWith } from "./test-tasks";

const NOW = new Date("2027-03-01T09:00:00Z");
const TICKED = new Date("2027-02-28T10:00:00Z");
const repeating = (day: number, extra: Partial<StoredTask> = {}): ListedTask =>
  row("r", { ...allDay(on(day)), occurrenceDate: on(day), tagIds: ["t"], ...extra });
const copy = (day: number, extra: Partial<StoredTask> = {}): ListedTask =>
  row("copy", { ...repeating(day), id: "copy", position: "aq", completedAt: NOW, repeatOf: "r", ...extra });
const pass = (day: number, state: "completed" | "skipped" = "completed") =>
  passing("r", { occurrenceDate: on(day), state, now: NOW, timeZone: BUDAPEST });
const saved = (task: ListedTask, made: ListedTask | null = null) => ({ status: "saved", task, made }) as const;

/** The task "r" repeats every Monday, and has a ticked subtask and an open one. */
function known(rule = "FREQ=WEEKLY;BYDAY=MO"): TaskState {
  const state = stateWith([row("a"), repeating(1, { subtaskCount: 2, completedSubtaskCount: 1 })]);
  const subtask = (id: string, completedAt: Date | null) => row(id, { parentId: "r", completedAt });
  const tasks = new Map(state.tasks);
  tasks.set("r", { ...repeating(1, { subtaskCount: 2, completedSubtaskCount: 1 }), repeat: stored(rule) });
  for (const each of [subtask("x", TICKED), subtask("y", null)]) tasks.set(each.id, each);
  return { ...state, tasks, tags: new Map([["t", { count: 1, next: null }]]) };
}
const taskIn = (state: TaskState, id = "r") => {
  const task = state.tasks.get(id);
  if (!task) throw new Error(`No ${id}`);
  return task;
};
const ticksIn = (state: TaskState) => ["x", "y"].map((id) => taskIn(state, id).completedAt !== null);
const countsIn = (state: TaskState) => [state.lists.get(LIST)?.openCount, state.lists.get(LIST)?.completedCount];

describe("what the browser knows of the rule", () => {
  it("counts only for the occurrence that the task has now", () => {
    const task = taskIn(known());
    expect(knownRepeat(task)).toBe(task.repeat);
    expect(knownRepeat({ ...task, occurrenceDate: on(8) })).toBeUndefined();
    expect(knownRepeat({ ...task, occurrenceDate: null })).toBeNull();
    expect(knownRepeat({ ...task, completedAt: NOW })).toBeNull();
    expect(knownRepeat(repeating(1))).toBeUndefined();
  });
});

describe("completing the current occurrence", () => {
  it("only checks its box until the server has answered", () => {
    const state = pass(1).apply(known());
    expect(isCompleting(taskIn(state))).toBe(true);
    expect(taskIn(state)).toMatchObject({ dueDate: on(1), completedAt: null });
    expect(ticksIn(state)).toEqual([true, false]);
  });

  it("then has the next date in the same place, open subtasks and the completed one", () => {
    const next = repeating(8, { subtaskCount: 2 });
    const state = pass(1).settle?.(known(), saved(next, copy(1, { subtaskCount: 2, completedSubtaskCount: 1 })));
    if (!state) throw new Error("no state");
    expect(taskIn(state)).toMatchObject({ ...next, position: "ar" });
    expect(isCompleting(taskIn(state))).toBe(false);
    expect(knownRepeat(taskIn(state))).toMatchObject({ occurrenceDate: on(8), repeatsFrom: on(8) });
    expect(ticksIn(state)).toEqual([false, false]);
    expect(openTasks(state, LIST).map(({ id }) => id)).toEqual(["a", "r"]);
    expect(completedTasks(state, LIST).map(({ id }) => id)).toEqual(["copy"]);
    expect(countsIn(state)).toEqual([2, 1]);
  });

  it("leaves the completed one out on the page of a tag, until it is opened again", () => {
    const state = pass(1).settle?.(known(), saved(repeating(8), copy(1))) as TaskState;
    expect(taggedTasks(state, "t").map(({ id }) => id)).toEqual(["r"]);
    expect(state.tags.get("t")?.count).toBe(1);

    const reopened = completing("copy", null).apply(state);
    expect(taskIn(reopened, "copy")).toMatchObject({ completedAt: null, occurrenceDate: null, repeatOf: null });
    expect(taggedTasks(reopened, "t").map(({ id }) => id)).toEqual(["r", "copy"]);
    expect(reopened.tags.get("t")?.count).toBe(2);
    expect(countsIn(reopened)).toEqual([3, 0]);
  });

  it("completes the task after the last one", () => {
    const done = repeating(1, { completedAt: NOW, subtaskCount: 2, completedSubtaskCount: 2 });
    const state = pass(1).settle?.(known("FREQ=WEEKLY;BYDAY=MO;COUNT=1"), saved(done)) as TaskState;
    expect(completedTasks(state, LIST).map(({ id }) => id)).toEqual(["r"]);
    expect(ticksIn(state)).toEqual([true, true]);
    expect(countsIn(state)).toEqual([1, 1]);
    expect(knownRepeat(taskIn(state))).toBeNull();
  });

  it("works without the rule, as in a list", () => {
    const before = stateWith([repeating(1)]);
    expect(isCompleting(taskIn(pass(1).apply(before)))).toBe(true);
    const state = pass(1).settle?.(before, saved(repeating(8), copy(1))) as TaskState;
    expect(taskIn(state).dueDate).toBe(on(8));
    expect(knownRepeat(taskIn(state))).toBeUndefined();
  });

  it("does not trust its own answer if the server has another one", () => {
    const state = pass(1).settle?.(known(), saved(repeating(15), copy(1))) as TaskState;
    expect(taskIn(state).dueDate).toBe(on(15));
    expect(knownRepeat(taskIn(state))).toBeUndefined();
  });
});

it("completes a later occurrence without touching the current one", () => {
  const state = pass(15).settle?.(known(), saved(taskIn(known()), copy(15))) as TaskState;
  expect(taskIn(state)).toMatchObject({ dueDate: on(1), completedSubtaskCount: 1 });
  expect(ticksIn(state)).toEqual([true, false]);
  expect(knownRepeat(taskIn(state))?.touched).toMatchObject([{ originalDate: on(15), state: "completed" }]);
  expect(taskIn(state, "copy").dueDate).toBe(on(15));
});

describe("skipping", () => {
  it("shows the next date at once if the browser knows the rule", () => {
    const state = pass(1, "skipped").apply(known());
    expect(taskIn(state)).toMatchObject({ dueDate: on(8), occurrenceDate: on(8), completedSubtaskCount: 0 });
    expect(knownRepeat(taskIn(state))).toMatchObject({ occurrenceDate: on(8) });
    expect(ticksIn(state)).toEqual([false, false]);
    expect(countsIn(state)).toEqual([2, 0]);
  });

  it("waits for the server if it does not", () => {
    const before = stateWith([repeating(1)]);
    expect(pass(1, "skipped").apply(before)).toBe(before);
    const state = pass(1, "skipped").settle?.(before, saved(repeating(8))) as TaskState;
    expect(taskIn(state).dueDate).toBe(on(8));
  });

  it("completes the task after the last one, and does nothing the second time", () => {
    const once = pass(1, "skipped").apply(known("FREQ=WEEKLY;BYDAY=MO;COUNT=1"));
    expect(taskIn(once).completedAt).toEqual(NOW);
    expect(pass(1, "skipped").apply(once)).toBe(once);
    const next = pass(1, "skipped").apply(known());
    expect(taskIn(pass(1, "skipped").apply(next)).dueDate).toBe(on(8));
  });
});

describe("in the store", () => {
  let store: TaskStore;
  const shown = (id = "r") => store.getView().tasks.get(id);
  beforeEach(() => {
    store = new TaskStore();
    store.receive(snapshot([row("a"), repeating(1)]));
  });
  const complete = (answer: SaveResult) => store.save(pass(1), async () => answer);

  it("goes back when completing fails", async () => {
    const outcome = store.save(pass(1), async () => {
      throw new Error("offline");
    });
    expect(shown()?.completing).toEqual([on(1)]);
    expect(await outcome).toBe("failed");
    expect(shown()).toMatchObject({ dueDate: on(1), completedAt: null });
    expect(shown()?.completing).toBeUndefined();
  });

  it("puts everything back with an undo, and takes the completed one away", async () => {
    const before = beforePassing(store.getView(), "r", on(1));
    if (!before) throw new Error("no task");
    await complete(saved(repeating(8), copy(1)));
    expect(shown("copy")).toBeDefined();
    await store.save(restoring("r", before, "copy"), async () => ({ status: "saved" }));
    expect(shown()).toMatchObject({ dueDate: on(1), occurrenceDate: on(1) });
    expect(shown("copy")).toBeUndefined();
    expect(store.getView().lists.get(LIST)).toMatchObject({ openCount: 2, completedCount: 0 });
  });

  it("opens a finished task again with an undo", async () => {
    const before = beforePassing(store.getView(), "r", on(1));
    if (!before) throw new Error("no task");
    await complete(saved(repeating(1, { completedAt: NOW })));
    expect(shown()?.completedAt).toEqual(NOW);
    await store.save(restoring("r", before, undefined), async () => ({ status: "saved" }));
    expect(shown()).toMatchObject({ completedAt: null, occurrenceDate: on(1) });
  });

  it("keeps the later state when an undo is refused", async () => {
    const before = beforePassing(store.getView(), "r", on(1));
    if (!before) throw new Error("no task");
    await complete(saved(repeating(8), copy(1)));
    await store.save(restoring("r", before, "copy"), async () => ({ status: "out_of_date" }));
    expect(shown()?.dueDate).toBe(on(8));
    expect(shown("copy")).toBeDefined();
  });
});

it("puts back the ticks of the subtasks with an undo", () => {
  const state = known();
  const before = beforePassing(state, "r", on(1));
  if (!before) throw new Error("no task");
  const passed = pass(1, "skipped").apply(state);
  const back = restoring("r", before, undefined).apply(passed);
  expect(ticksIn(back)).toEqual([true, false]);
  expect(taskIn(back)).toEqual(taskIn(state));
});

describe("a later occurrence", () => {
  it("is the task with other dates and open subtasks", () => {
    const task = taskIn(known());
    expect(occurrenceOf(task, null)).toBe(task);
    expect(occurrenceOf(task, on(1))).toBe(task);
    expect(occurrenceOf(task, on(8))).toMatchObject({ id: "r", dueDate: on(8), isLater: true, completedSubtaskCount: 0 });
    // Not in the rule, over, or not known.
    expect(occurrenceOf(task, on(9))).toBeNull();
    expect(occurrenceOf(taskIn(pass(8, "skipped").apply(known())), on(8))).toBeNull();
    expect(occurrenceOf({ ...task, repeat: undefined }, on(8))).toBeNull();
  });

  it("has a row of its own, which only it marks as open", () => {
    const task = taskIn(known());
    const later = occurrenceOf(task, on(8)) as StoredTask;
    expect([rowKey(task), rowKey(later), rowKey(copy(8)), rowKey(row("a"))]).toEqual([
      `r ${on(1)}`,
      `r ${on(8)}`,
      `r ${on(8)}`,
      "a",
    ]);
    expect([task, later].map((each) => isOpenRow(each, "r"))).toEqual([true, false]);
    expect([task, later].map((each) => isOpenRow(each, rowKey(later)))).toEqual([false, true]);
  });
});

describe("the rule", () => {
  const daily = stored("FREQ=DAILY");

  it("changes once that is saved, and a split adds the new task", () => {
    const made = row("n", { ...allDay(on(8)), occurrenceDate: on(8) });
    const change = changingRule("r", { task: daily, made: { ...daily, occurrenceDate: on(8) } });
    const state = known();
    expect(change.apply(state)).toBe(state);
    const next = change.settle?.(state, saved(repeating(1), made)) ?? state;
    expect(knownRepeat(taskIn(next))).toBe(daily);
    expect(knownRepeat(taskIn(next, "n"))).toMatchObject({ rule: "FREQ=DAILY" });
  });

  it("goes away, and the date stays", () => {
    const state = known();
    const next = stoppingRepeat("r").settle?.(state, { status: "saved" }) ?? state;
    expect(taskIn(next)).toMatchObject({ ...allDay(on(1)), occurrenceDate: null, repeat: null });
  });
});
