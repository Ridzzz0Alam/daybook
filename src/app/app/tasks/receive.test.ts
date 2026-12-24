import { describe, expect, it } from "vitest";
import { stored } from "@/modules/tasks/domain/repeat-test-data";
import { NO_DATES } from "@/modules/tasks/domain/schedule";
import {
  receiveCalendar,
  receiveCompletedPage,
  receiveDetail,
  receiveOpenPage,
  receiveSnapshot,
  receiveTaggedPage,
  receiveTasks,
} from "./receive";
import { completing } from "./repeat-state";
import { completedTasks, editing, openTasks, subtasksOf, taggedTasks } from "./task-state";
import { LIST, row, snapshot, stateWith, titles } from "./test-tasks";

const at = (id: string) => ({ position: `a${id}`, id });
const firstPage = { ...snapshot([row("a"), row("b")], { openCount: 5 }), open: { tasks: [row("a"), row("b")], next: at("b") } };
const empty = { tasks: new Map(), lists: new Map(), tags: new Map() };

describe("tasks from any list", () => {
  it("keeps the notes it had, and shows none in a list before the tasks above them are there", () => {
    const one = editing("a", { notes: "Kept" }).apply(receiveSnapshot(empty, firstPage));
    const two = receiveTasks(one, [row("a", { title: "New" }), row("d")]);

    expect(two.tasks.get("a")).toMatchObject({ title: "New", notes: "Kept" });
    expect(two.tasks.has("d")).toBe(true);
    expect(titles(openTasks(two, LIST))).toBe("NewB");
    expect(two.lists).toEqual(one.lists);
  });
});

describe("the tasks of a calendar", () => {
  const range = { from: "2027-03-01", to: "2027-03-30" };
  const now = new Date("2027-03-04T11:00:00Z");
  const zone = { timeZone: "UTC" };
  const noRepeats = { repeating: [], repeats: {} };
  const due = (id: string, dueDate: string) => row(id, { dueDate });
  const known = stateWith([
    due("a", "2027-03-10"),
    due("b", "2027-03-10"),
    due("c", "2027-02-01"),
    due("d", "2027-02-01"),
    due("e", "2027-04-01"),
    row("f"),
  ]);
  const datesIn = (state: typeof known) => [...state.tasks.values()].map(({ id, dueDate }) => [id, dueDate]);

  it("come in with new dates, and a task that is no longer there loses its date but stays in its list", () => {
    const inRange = { tasks: [due("a", "2027-03-11"), due("g", "2027-03-12")], ...noRepeats, ...zone };
    const overdue = { tasks: [due("c", "2027-02-01")], ...zone, now };
    const next = receiveCalendar(known, { range, inRange, overdue });

    expect(datesIn(next)).toEqual([
      ["a", "2027-03-11"],
      ["b", null],
      ["c", "2027-02-01"],
      ["d", null],
      ["e", "2027-04-01"],
      ["f", null],
      ["g", "2027-03-12"],
    ]);
    expect(next.tasks.get("b")).toEqual({ ...known.tasks.get("b"), ...NO_DATES, repeat: null });
    expect(next.lists).toEqual(known.lists);
  });

  it("say nothing about overdue tasks that were not asked for", () => {
    const next = receiveCalendar(known, { range, inRange: { tasks: [], ...noRepeats, ...zone }, overdue: null });
    expect(datesIn(next).slice(0, 4)).toEqual([["a", null], ["b", null], ["c", "2027-02-01"], ["d", "2027-02-01"]]);
  });

  it("go by the moment and the zone of the answers", () => {
    const at = (id: string, time: string) => row(id, { dueAt: new Date(`2027-03-04T${time}Z`), timeZone: "UTC" });
    const state = stateWith([at("a", "11:00:00"), at("b", "11:01:00"), at("c", "10:59:00")]);
    const day = { from: "2027-01-01", to: "2027-01-02" };
    const next = receiveCalendar(state, {
      range: day,
      inRange: { tasks: [], ...noRepeats, ...zone },
      overdue: { tasks: [at("a", "11:00:00")], ...zone, now },
    });
    expect([...next.tasks.values()].map(({ dueAt }) => dueAt !== null)).toEqual([true, true, false]);
  });

  it("bring the rules of repeating tasks, and forget those that are no longer there", () => {
    const repeating = (id: string) => row(id, { dueDate: "2027-02-22", occurrenceDate: "2027-02-22" });
    const repeat = stored("FREQ=WEEKLY;BYDAY=MO", { startsOn: "2027-02-22", repeatsFrom: "2027-02-22", occurrenceDate: "2027-02-22" });
    const ended = { ...repeat, rule: "FREQ=WEEKLY;BYDAY=MO;COUNT=1" };
    const state = stateWith([repeating("r"), { ...repeating("s"), repeat }, { ...repeating("t"), repeat: ended }]);
    const next = receiveCalendar(state, {
      range,
      inRange: { tasks: [], repeating: [repeating("r")], repeats: { r: repeat }, ...zone },
      overdue: null,
    });
    // The one that ended before these days is not in the answer either, but still true.
    expect([...next.tasks.values()].map((task) => task.repeat)).toEqual([repeat, undefined, ended]);
  });
});

describe("pages of open tasks", () => {
  it("shows every task once and in order when pages overlap", () => {
    const one = receiveSnapshot(empty, firstPage);
    const two = receiveOpenPage(one, LIST, at("b"), { tasks: [row("c"), row("b"), row("d")], next: null });

    expect(titles(openTasks(two, LIST))).toBe("ABCD");
    expect(two.lists.get(LIST)).toMatchObject({ openNext: null, openCount: 5 });
  });

  it("does not show a task past the loaded pages until those before it are there", () => {
    const one = receiveSnapshot(empty, firstPage);
    const withDetail = receiveDetail(one, { task: { ...row("d"), notes: "", parentTitle: null }, subtasks: [], repeat: null });
    expect(titles(openTasks(withDetail, LIST))).toBe("AB");

    const two = receiveOpenPage(withDetail, LIST, at("b"), { tasks: [row("c"), row("d")], next: null });
    expect(titles(openTasks(two, LIST))).toBe("ABCD");
  });

  it("drops tasks that are gone from the page, and keeps what was loaded after it", () => {
    const all = receiveOpenPage(receiveSnapshot(empty, firstPage), LIST, at("b"), {
      tasks: [row("c"), row("d")],
      next: at("d"),
    });
    const again = receiveSnapshot(all, { ...firstPage, open: { tasks: [row("a"), row("c")], next: at("c") } });

    expect(titles(openTasks(again, LIST))).toBe("ACD");
    expect(again.lists.get(LIST)?.openNext).toEqual(at("d"));
  });

  it("keeps a change that is newer than the page, and the counts with it", () => {
    const state = editing("a", { title: "New" }).apply(completing("b", new Date()).apply(stateWith([row("a"), row("b")])));
    const next = receiveSnapshot(state, snapshot([row("a"), row("b")]), () => true);

    expect(titles(openTasks(next, LIST))).toBe("New");
    expect(next.lists.get(LIST)).toMatchObject({ openCount: 1, completedCount: 1 });
  });

  it("keeps the notes that were loaded, which pages do not have", () => {
    const state = receiveDetail(stateWith([row("a")]), { task: { ...row("a"), notes: "Notes", parentTitle: null }, subtasks: [], repeat: null });
    expect(receiveSnapshot(state, snapshot([row("a", { title: "New" })])).tasks.get("a")).toMatchObject({
      title: "New",
      notes: "Notes",
    });
  });
});

it("merges pages of completed tasks, the latest first", () => {
  const done = (id: string, day: number) => row(id, { completedAt: new Date(Date.UTC(2026, 0, day)) });
  const cursor = { completedAt: new Date(Date.UTC(2026, 0, 2)), id: "b" };
  const one = receiveCompletedPage(stateWith([]), LIST, undefined, { tasks: [done("a", 3), done("b", 2)], next: cursor });
  const two = receiveCompletedPage(one, LIST, cursor, { tasks: [done("c", 2), done("d", 1)], next: null });

  expect(titles(completedTasks(one, LIST))).toBe("AB");
  expect(titles(completedTasks(two, LIST))).toBe("ABCD");
});

describe("pages of a tag", () => {
  const tagged = (id: string) => row(id, { tagIds: ["t"] });
  const first = { kind: "tag" as const, tagId: "t", page: { tasks: [tagged("d"), tagged("c")], next: { id: "c" } }, count: 4 };

  it("merges them, the newest first, and shows none past the loaded pages", () => {
    const one = receiveSnapshot(stateWith([tagged("a")]), first);
    expect(titles(taggedTasks(one, "t"))).toBe("DC");

    const two = receiveTaggedPage(one, "t", { id: "c" }, { tasks: [tagged("b"), tagged("a")], next: null });
    expect(titles(taggedTasks(two, "t"))).toBe("DCBA");
    expect(two.tags.get("t")).toEqual({ count: 4, next: null });
  });

  it("takes the tag off a task that is not on the page, and leaves the task in its list", () => {
    const state = receiveSnapshot(stateWith([tagged("e"), tagged("d")]), first);
    expect(titles(taggedTasks(state, "t"))).toBe("DC");
    expect(state.tasks.get("e")).toMatchObject({ tagIds: [] });
    expect(titles(openTasks(state, LIST))).toContain("E");
  });

  it("keeps a tag that was added just now, and the count with it", () => {
    const known = receiveSnapshot(stateWith([]), { ...first, count: 5 });
    const state = { ...known, tasks: new Map(known.tasks).set("e", tagged("e")) };
    const next = receiveSnapshot(state, first, ({ id }) => id === "e");
    expect(titles(taggedTasks(next, "t"))).toBe("EDC");
    expect(next.tags.get("t")?.count).toBe(5);
  });
});

it("takes the counts of the sidebar, unless newer ones are known", () => {
  const counts = { kind: "counts" as const, open: { [LIST]: 7, other: 2 } };
  const state = stateWith([row("a")]);

  expect(receiveSnapshot(state, counts).lists.get(LIST)?.openCount).toBe(7);
  const kept = receiveSnapshot(state, counts, () => true);
  expect(kept.lists.get(LIST)?.openCount).toBe(1);
  expect(kept.lists.get("other")?.openCount).toBe(2);
});

it("replaces the subtasks of a task with the ones that were loaded, and counts them", () => {
  const sub = (id: string, completedAt: Date | null = null) => row(id, { parentId: "a", completedAt });
  const task = { ...row("a"), notes: "", parentTitle: null };
  const before = receiveDetail(stateWith([row("a")]), { task, subtasks: [sub("x"), sub("y")], repeat: null });
  const state = receiveDetail(before, { task, subtasks: [sub("y", new Date()), sub("z")], repeat: null });

  expect(titles(subtasksOf(state, "a"))).toBe("YZ");
  expect(state.tasks.get("a")).toMatchObject({ subtaskCount: 2, completedSubtaskCount: 1 });
});
