import { expect, describe, it } from "vitest";
import type { ListOverview } from "@/modules/lists/domain/lists";
import { row } from "../../tasks/store/test-tasks";
import type { StoredTask } from "../../tasks/store/task-state";
import { monthsOf, timelineOf } from "./timeline";

const BUDAPEST = "Europe/Budapest";
const range = { from: "2027-03-01", to: "2027-03-28" };
const list = (id: string, folderId: string | null = null) => ({ id, name: id, folderId }) as ListOverview["inbox"];
const overview = {
  inbox: list("Inbox"),
  folders: [{ id: "f2" }, { id: "f1" }],
  lists: [list("Loose"), list("In 1", "f1"), list("In 2", "f2"), list("Empty")],
  columns: [],
} as unknown as ListOverview;

const task = (id: string, startDate: string | null, dueDate: string, extra: Partial<StoredTask> = {}) =>
  row(id, { listId: "Inbox", startDate, dueDate, ...extra });
const groupsOf = (...tasks: StoredTask[]) => timelineOf(tasks, range, overview, BUDAPEST);
const barsOf = (...tasks: StoredTask[]) => groupsOf(...tasks).flatMap((group) => group.tasks.flatMap(({ rows }) => rows));
const bar = (one: StoredTask) => barsOf(one)[0]?.[0];

describe("the lists", () => {
  it("are in the order of the sidebar, without those that have no tasks", () => {
    const tasks = ["Loose", "In 1", "In 2", "Inbox"].map((listId) => task(listId, null, "2027-03-04", { listId }));
    expect(groupsOf(...tasks).map(({ name }) => name)).toEqual(["Inbox", "In 2", "In 1", "Loose"]);
    expect(groupsOf()).toEqual([]);
  });

  it("have their tasks by start, and then by when they are due", () => {
    const tasks = [
      task("late", null, "2027-03-09"),
      task("long", "2027-03-02", "2027-03-20"),
      task("short", "2027-03-02", "2027-03-03"),
      row("evening", { listId: "Inbox", dueAt: new Date("2027-03-02T19:00:00Z"), timeZone: BUDAPEST }),
      row("morning", { listId: "Inbox", dueAt: new Date("2027-03-02T08:00:00Z"), timeZone: BUDAPEST }),
    ];
    expect(groupsOf(...tasks)[0]?.tasks.map(({ id }) => id)).toEqual(["short", "long", "morning", "evening", "late"]);
  });
});

describe("a bar", () => {
  it("goes from the start to the due date, or is one day long", () => {
    expect(bar(task("a", "2027-03-04", "2027-03-06"))).toMatchObject({ column: 3, span: 3, startsBefore: false, endsAfter: false });
    expect(bar(task("a", null, "2027-03-28"))).toMatchObject({ column: 27, span: 1, room: 1, isLast: true });
  });

  it("goes by the days in the user's zone", () => {
    const night = row("n", { listId: "Inbox", startAt: new Date("2027-03-05T22:30:00Z"), dueAt: new Date("2027-03-06T01:00:00Z"), timeZone: BUDAPEST });
    expect(bar(night)).toMatchObject({ column: 4, span: 2 });
  });

  it("is cut off at the ends of the range", () => {
    expect(bar(task("a", "2027-02-20", "2027-03-02"))).toMatchObject({ column: 0, span: 2, startsBefore: true, endsAfter: false });
    expect(bar(task("a", "2027-03-27", "2027-04-02"))).toMatchObject({ column: 26, span: 2, startsBefore: false, endsAfter: true });
    expect(bar(task("a", "2027-01-01", "2027-12-31"))).toMatchObject({ column: 0, span: 28, startsBefore: true, endsAfter: true });
  });

  it("is only there for days in the range", () => {
    expect(barsOf(task("a", null, "2027-02-28"), task("b", null, "2027-03-29"), row("undated", { listId: "Inbox" }))).toEqual([]);
  });
});

describe("a repeating task", () => {
  /** The task itself, and its later dates. */
  const occurrence = (from: string, to: string, isCurrent = false) =>
    task("r", from, to, { occurrenceDate: from, ...(isCurrent ? {} : { isLater: true }) });
  /** A row of its own in the database. */
  const completed = (day: string) => task("done", null, day, { repeatOf: "r", completedAt: new Date(`${day}T10:00:00Z`) });

  it("has its completed, current and later dates in one row, and each title has room up to the next bar", () => {
    const rows = barsOf(occurrence("2027-03-18", "2027-03-18"), occurrence("2027-03-11", "2027-03-11", true), completed("2027-03-04"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.map(({ column, room, isLast }) => [column, room, isLast])).toEqual([
      [3, 7, false],
      [10, 7, false],
      [17, 11, true],
    ]);
  });

  it("has more rows if its dates overlap", () => {
    const rows = barsOf(occurrence("2027-03-01", "2027-03-03", true), occurrence("2027-03-03", "2027-03-05"), occurrence("2027-03-05", "2027-03-07"));
    expect(rows.map((bars) => bars.map(({ column }) => column))).toEqual([[0, 4], [2]]);
  });
});

it("names each month over its days", () => {
  expect(monthsOf(["2027-03-30", "2027-03-31", "2027-04-01"])).toEqual([
    { first: "2027-03-30", count: 2 },
    { first: "2027-04-01", count: 1 },
  ]);
});
