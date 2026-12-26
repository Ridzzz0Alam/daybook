import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { db, deleteUsers, newUser } from "@/modules/tasks/service/test-data";
import { copyOf, day, deviceOf, due, fieldsOf, place, START } from "@/test/sync-device";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
vi.mocked(getDb).mockReturnValue(db);

afterAll(deleteUsers);

let userId: string;
let a: ReturnType<typeof deviceOf>;
let b: ReturnType<typeof deviceOf>;
let listId: string;
let taskId: string;
let sub: string;

/** Every Monday from 1 March 2027, with one subtask. */
beforeEach(async () => {
  userId = await newUser();
  a = deviceOf(userId, "a");
  b = deviceOf(userId, "b");
  [listId, taskId, sub] = [uuidv7(), uuidv7(), uuidv7()];
  const made = await a.push(
    a.set(0, "list", listId, { name: "Home", folderId: null, position: "a0" }),
    a.set(0, "task", taskId, { title: "Plants", ...place(listId), ...due("2027-03-01", "FREQ=WEEKLY;BYDAY=MO") }),
    a.set(0, "task", sub, { title: "Balcony", ...place(listId, "a0", taskId) }),
  );
  expect(made).toEqual(["done", "done", "done"]);
});

const task = (id = taskId) => fieldsOf(userId, "task", id);
const clocksOf = async (id = taskId) => (await copyOf(userId)).get(`task ${id}`)?.clocks;
const on = (occurrenceDate: string) => ({ id: taskId, occurrenceDate });
const copies = async () => [...(await copyOf(userId)).values()].filter((row) => row.fields.repeatOf === taskId);

describe("a repeating task", () => {
  it("comes with all that a device needs to calculate its occurrences", async () => {
    expect(await task()).toMatchObject({
      dueDate: "2027-03-01",
      rule: "FREQ=WEEKLY;BYDAY=MO",
      repeat: {
        startsOn: "2027-03-01",
        repeatsFrom: "2027-03-01",
        occurrenceDate: "2027-03-01",
        clockTime: null,
        timeZone: null,
        startDaysBefore: null,
        startTime: null,
        touched: [],
      },
    });
  });

  it("loses its repeat to a later change of dates, and keeps it against an earlier one", async () => {
    await a.push(a.set(5, "task", taskId, due("2027-03-01", "FREQ=DAILY")));
    await b.push(b.set(4, "task", taskId, due("2027-03-20")));
    expect(await task()).toMatchObject({ rule: "FREQ=DAILY" });
    await b.push(b.set(6, "task", taskId, due("2027-03-20")));
    expect(await task()).toMatchObject({ rule: null, repeat: null, dueDate: "2027-03-20", occurrenceDate: null });
  });

  it("cannot be completed as a whole, and a completed task cannot repeat", async () => {
    expect(await b.push(b.set(1, "task", taskId, { completed: true }))).toEqual(["out_of_date"]);
    const both = { completed: true, ...due("2027-03-01", "FREQ=DAILY") };
    expect(await b.push(b.set(1, "task", taskId, both))).toEqual(["out_of_date"]);
    expect(await task()).toMatchObject({ completed: false, rule: "FREQ=WEEKLY;BYDAY=MO" });
    const once = uuidv7();
    await a.push(a.set(1, "task", once, { title: "Once", ...place(listId, "a1"), completed: true }));
    await b.push(b.set(2, "task", once, due("2027-03-01", "FREQ=DAILY")));
    expect(await task(once)).toMatchObject({ completed: true, dueDate: "2027-03-01", rule: null });
  });
});

describe("completing and skipping an occurrence", () => {
  it("does it once when two devices do it, with the time of the first that arrives", async () => {
    await a.push(a.set(1, "task", sub, { completed: true }), a.act(2, "completeOccurrence", on("2027-03-01")));
    expect(await b.push(b.act(3, "completeOccurrence", on("2027-03-01")))).toEqual(["done"]);
    expect(await task()).toMatchObject({ dueDate: "2027-03-08", completed: false });
    expect(await copies()).toMatchObject([{ fields: { completedAt: new Date(START + 2 * 60_000), occurrenceDate: "2027-03-01" } }]);
    expect(await task(sub)).toMatchObject({ completed: false });
    expect(await clocksOf()).toMatchObject({ dates: a.clock(2) });
    expect(await clocksOf(sub)).toMatchObject({ completed: a.clock(2) });
  });

  it("does not let a tick of the occurrence before count for the next one", async () => {
    await a.push(a.act(3, "completeOccurrence", on("2027-03-01")));
    await b.push(b.set(2, "task", sub, { completed: true }));
    expect(await task(sub)).toMatchObject({ completed: false });
  });

  it("does not let a repeated completion win over a change of dates made in between", async () => {
    await a.push(a.act(1, "completeOccurrence", on("2027-03-01")), a.act(5, "completeOccurrence", on("2027-03-01")));
    await b.push(b.set(3, "task", taskId, due("2027-04-01")));
    expect(await task()).toMatchObject({ dueDate: "2027-04-01", rule: null });
  });

  it("refuses an occurrence that the task does not have, and anything on one in the trash", async () => {
    expect(await a.push(a.act(1, "skipOccurrence", on("2027-03-02")))).toEqual(["out_of_date"]);
    await a.push(a.set(2, "task", taskId, { trashed: true }));
    expect(await b.push(b.act(3, "skipOccurrence", on("2027-03-01")))).toEqual(["out_of_date"]);
    expect(await b.push(b.act(3, "skipOccurrence", { ...on("2027-03-01"), id: uuidv7() }))).toEqual(["not_found"]);
    expect(await b.push(b.act(3, "skipOccurrence", { id: "x" }))).toEqual(["invalid"]);
  });

  it("puts back everything with undo, and refuses it if the dates changed since", async () => {
    await a.push(a.set(1, "task", sub, { completed: true }));
    const change = a.act(2, "completeOccurrence", on("2027-03-01"));
    await a.push(change, a.act(3, "undo", { id: taskId, changeId: change.id }));
    expect(await task()).toMatchObject({ dueDate: "2027-03-01" });
    expect(await task(sub)).toMatchObject({ completed: true });
    expect(await copies()).toEqual([]);
    const skip = a.act(4, "skipOccurrence", on("2027-03-01"));
    await a.push(skip);
    await b.push(b.set(5, "task", taskId, due("2027-05-01")));
    expect(await a.push(a.act(6, "undo", { id: taskId, changeId: skip.id }))).toEqual(["out_of_date"]);
    expect(await task()).toMatchObject({ dueDate: "2027-05-01" });
  });
});

it("takes the dates off a repeating task, and undo brings all of them back", async () => {
  await a.push(a.act(1, "moveOccurrence", { ...on("2027-03-08"), ...day("2027-03-09") }));
  const before = (await task()) ?? {};
  const change = a.act(2, "removeDates", { id: taskId });
  expect(await a.push(change)).toEqual(["done"]);
  expect(await task()).toMatchObject({ dueDate: null, rule: null, repeat: null, occurrenceDate: null });
  expect(await a.push(a.act(3, "undo", { id: taskId, changeId: change.id }))).toEqual(["done"]);
  const { dueDate, rule, repeat } = before;
  expect(await task()).toMatchObject({ dueDate, rule, repeat });
});

describe("an action with more in it than it should have", () => {
  it("cannot take the id of another change, or touch another task", async () => {
    const other = uuidv7();
    await a.push(a.set(1, "task", other, { title: "Other", ...place(listId, "a1") }));
    const before = await clocksOf(other);
    const change = a.act(2, "completeOccurrence", { ...on("2027-03-01"), changeId: uuidv7(), newTaskId: other });
    expect(await a.push(change)).toEqual(["done"]);
    expect(await clocksOf(other)).toEqual(before);
    expect(await a.push(a.act(3, "undo", { id: taskId, changeId: change.id }))).toEqual(["done"]);
    expect(await task()).toMatchObject({ dueDate: "2027-03-01" });
  });
});

describe("changing occurrences", () => {
  const moved = (dueDate: string) => ({ ...on("2027-03-08"), ...day(dueDate) });
  const touched = async () => ((await task())?.repeat as { touched: { dueDate: string }[] }).touched;

  it("lets the later of two moves of one occurrence win, in both orders", async () => {
    await a.push(a.act(5, "moveOccurrence", moved("2027-03-10")));
    expect(await b.push(b.act(4, "moveOccurrence", moved("2027-03-09")))).toEqual(["done"]);
    expect(await touched()).toMatchObject([{ originalDate: "2027-03-08", state: "moved", dueDate: "2027-03-10" }]);
    await b.push(b.act(6, "moveOccurrence", moved("2027-03-09")));
    expect(await touched()).toMatchObject([{ dueDate: "2027-03-09" }]);
    expect(await clocksOf()).toMatchObject({ "occurrence:2027-03-08": b.clock(6) });
    await a.push(a.act(7, "completeOccurrence", on("2027-03-01")), a.act(8, "completeOccurrence", on("2027-03-08")));
    expect(Object.keys((await clocksOf()) ?? {}).filter((key) => key.startsWith("occurrence:"))).toEqual([]);
  });

  it("splits the task once if two devices change all later ones, and tells the second", async () => {
    const later = (device: typeof a, dueDate: string, rule: string) =>
      device.act(2, "changeLaterOccurrences", { ...on("2027-03-15"), ...due(dueDate, rule), newTaskId: uuidv7() });
    const first = later(a, "2027-03-16", "FREQ=WEEKLY;BYDAY=TU");
    expect(await a.push(first)).toEqual(["done"]);
    expect(await b.push(later(b, "2027-03-17", "FREQ=WEEKLY;BYDAY=WE"))).toEqual(["out_of_date"]);
    const { newTaskId } = first.input as { newTaskId: string };
    expect(await task(newTaskId)).toMatchObject({ dueDate: "2027-03-16", rule: "FREQ=WEEKLY;BYDAY=TU", repeatOf: null });
    expect(await clocksOf(newTaskId)).toMatchObject({ dates: a.clock(2) });
    expect((await task())?.rule).toContain("UNTIL=");
  });

  it("ends the repeat before an occurrence, and takes that back", async () => {
    const end = a.act(1, "endBeforeOccurrence", on("2027-03-15"));
    expect(await a.push(end)).toEqual(["done"]);
    expect((await task())?.rule).toContain("UNTIL=");
    expect(await a.push(a.act(2, "undo", { id: taskId, changeId: end.id }))).toEqual(["done"]);
    expect(await task()).toMatchObject({ rule: "FREQ=WEEKLY;BYDAY=MO" });
  });
});
