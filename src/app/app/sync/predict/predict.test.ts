import { beforeEach, describe, expect, it } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { writeHlc } from "@/modules/sync/domain/hlc";
import type { Fields } from "@/modules/sync/domain/merge";
import type { SyncedEntity } from "@/modules/sync/domain/protocol";
import type { NewChange, Row, Waiting } from "../device-db";
import { keyOf } from "../device-store";
import { isGuess } from "./occurrences";
import { predict } from "./predict";
import { inTrash, NEW_TASK, type TaskFields } from "./task-fields";

/*
 * That the result is what the server makes of it is checked against the real server, with random changes
 * (`src/modules/sync/service/prediction.integration.test.ts`). Here is what that cannot show.
 */

const NOON = Date.UTC(2027, 2, 1, 12);
const [inbox, work] = [uuidv7(), uuidv7()];
const DAILY = { dueDate: "2027-03-01", dueAt: null, startDate: null, startAt: null, timeZone: null, rule: "FREQ=DAILY" };

let rows: Map<string, Row>;
let waiting: Waiting[];
let now: number;

const put = (entity: SyncedEntity, id: string, fields: Fields) => rows.set(keyOf({ entity, id }), { entity, id, fields, clocks: {} });

beforeEach(() => {
  rows = new Map();
  waiting = [];
  now = NOON;
  put("list", inbox, { name: "Inbox", folderId: null, position: "a0", view: "list", isInbox: true, ...inTrash(null, null) });
  put("list", work, { name: "Work", folderId: null, position: "a1", view: "list", isInbox: false, ...inTrash(null, null) });
});

function addTask(fields: Partial<TaskFields> = {}): string {
  const id = uuidv7();
  put("task", id, { ...NEW_TASK, title: "Task", listId: work, position: "a0", ...fields });
  return id;
}

/** The user does something, a second after what they did before. */
function act(change: NewChange, undo?: Waiting["undo"]): string {
  const id = uuidv7();
  now += 1_000;
  const hlc = writeHlc({ millis: now, counter: 0, deviceId: "here" });
  waiting.push({ change: { id, hlc, ...change }, answered: false, ...(undo && { undo }) });
  return id;
}
const set = (entity: SyncedEntity, entityId: string, fields: Fields) => act({ entity, entityId, fields, basedOn: null });

const show = (timeZone = "UTC") => predict(rows, waiting, timeZone);
const task = (id: string, from = show()) => from.rows.get(`task ${id}`)?.fields as TaskFields | undefined;

/** The server has all of it, and the copy shows it. */
function confirm() {
  const { rows: next, undos } = show();
  rows = new Map(next);
  waiting = [];
  return undos;
}

describe("the copy with waiting changes on top", () => {
  it("is the copy itself if nothing waits", () => {
    expect(show().rows).toBe(rows);
  });

  it("leaves the copy as it is, and keeps the rows that no change touches", () => {
    const [changed, other] = [addTask(), addTask()];
    const before = structuredClone(rows);
    set("task", changed, { title: "New" });
    const { rows: shown } = show();
    expect(shown.get(`task ${changed}`)?.fields.title).toBe("New");
    expect(shown.get(`task ${other}`)).toBe(rows.get(`task ${other}`));
    expect(rows).toEqual(before);
  });

  it("does nothing of a change that the server will refuse, and goes on with the next", () => {
    const id = addTask({ parentId: addTask() });
    // Subtasks have no dates.
    set("task", id, { title: "Half", ...DAILY });
    set("task", id, { priority: 2 });
    expect(task(id)).toMatchObject({ title: "Task", priority: 2, dueDate: null });
  });

  it("shows something later from another device instead of what waits", () => {
    const id = addTask();
    const later = writeHlc({ millis: NOON + 60_000, counter: 0, deviceId: "there" });
    rows.set(`task ${id}`, { ...rows.get(`task ${id}`)!, clocks: { title: later } });
    set("task", id, { title: "Mine", priority: 3 });
    expect(task(id)).toMatchObject({ title: "Task", priority: 3 });
  });

  it("completes the subtasks with their task, but not one that was reopened later", () => {
    const id = addTask();
    const [open, reopened] = [addTask({ parentId: id }), addTask({ parentId: id })];
    const later = writeHlc({ millis: NOON + 60_000, counter: 0, deviceId: "there" });
    rows.set(`task ${reopened}`, { ...rows.get(`task ${reopened}`)!, clocks: { completed: later } });
    set("task", id, { completed: true });
    expect([id, open, reopened].map((each) => task(each)?.completed)).toEqual([true, true, false]);
  });

  it("leaves out a tag that was deleted meanwhile, also from the clocks", () => {
    const id = addTask();
    const tag = uuidv7();
    set("task", id, { title: "New", tags: { [tag]: true } });
    expect(task(id)).toMatchObject({ title: "New", tags: {} });
    expect(Object.keys(show().rows.get(`task ${id}`)?.clocks ?? {})).toEqual(["title"]);
  });

  it("ignores a change for something that is not there any more", () => {
    set("task", uuidv7(), { title: "Late" });
    expect(show().rows.size).toBe(rows.size);
  });

  it("uses a tag that is there already for a new one with its name", () => {
    const [known, typed, id] = [uuidv7(), uuidv7(), addTask()];
    put("tag", known, { name: "Home" });
    set("tag", typed, { name: "home" });
    set("task", id, { tags: { [typed]: true } });
    expect(task(id)?.tags).toEqual({ [known]: true });
    expect(show().rows.has(`tag ${typed}`)).toBe(false);
  });
});

describe("occurrences", () => {
  const complete = (id: string, occurrenceDate: string) => act({ action: "completeOccurrence", input: { id, occurrenceDate } });
  const repeating = () => {
    const id = addTask();
    set("task", id, DAILY);
    confirm();
    return id;
  };
  const copiesOf = (id: string) => [...show().rows.values()].filter((row) => row.fields.repeatOf === id);

  it("completes one: a copy whose real id only the server knows, and the task moves on", () => {
    const id = repeating();
    complete(id, "2027-03-01");
    expect(task(id)).toMatchObject({ completed: false, dueDate: "2027-03-02", occurrenceDate: "2027-03-02" });
    const [copy] = copiesOf(id);
    expect(copy?.fields).toMatchObject({ completedAt: new Date(now).toISOString(), dueDate: "2027-03-01" });
    expect(isGuess(copy?.id ?? "")).toBe(true);
    // Otherwise the list on the screen would build the row again each time.
    expect(copiesOf(id)[0]?.id).toBe(copy?.id);
  });

  it("counts from today in the zone of the user", () => {
    const id = repeating();
    set("task", id, { ...DAILY, dueDate: "2027-02-20" });
    complete(id, "2027-02-20");
    expect(task(id, show("UTC"))?.dueDate).toBe("2027-03-01");
    // It is 02:00 on the next day there.
    expect(task(id, show("Pacific/Kiritimati"))?.dueDate).toBe("2027-03-02");
  });

  it("takes back what the server has already, with what was kept", () => {
    const id = repeating();
    const before = rows;
    const changeId = complete(id, "2027-03-01");
    const undo = confirm().get(id) ?? undefined;
    expect(task(id)?.dueDate).toBe("2027-03-02");
    expect(copiesOf(id)).toHaveLength(1);
    act({ action: "undo", input: { id, changeId } }, undo);
    expect(task(id)).toEqual(before.get(`task ${id}`)?.fields);
    expect(copiesOf(id)).toEqual([]);
  });

  it("finds the copy also after the user changed something about it", () => {
    const id = repeating();
    const changeId = complete(id, "2027-03-01");
    const undo = confirm().get(id) ?? undefined;
    set("task", copiesOf(id)[0]?.id ?? "", { completed: true, title: "Done", priority: 3 });
    act({ action: "undo", input: { id, changeId } }, undo);
    expect(copiesOf(id)).toEqual([]);
  });

  it("does not take it back if something else happened to the dates since", () => {
    const id = repeating();
    const changeId = complete(id, "2027-03-01");
    const undo = confirm().get(id) ?? undefined;
    act({ action: "skipOccurrence", input: { id, occurrenceDate: "2027-03-02" } });
    confirm();
    act({ action: "undo", input: { id, changeId } }, undo);
    expect(task(id)?.dueDate).toBe("2027-03-03");
    expect(copiesOf(id)).toHaveLength(1);
  });

  it("does not take back the last one after another device gave the finished task other dates", () => {
    const id = addTask();
    set("task", id, { ...DAILY, rule: "FREQ=DAILY;COUNT=1" });
    confirm();
    const changeId = complete(id, "2027-03-01");
    const undo = confirm().get(id) ?? undefined;
    expect(task(id)).toMatchObject({ completed: true, rule: null });
    const undoIt = () => act({ action: "undo", input: { id, changeId } }, undo);
    undoIt();
    expect(task(id)).toMatchObject({ completed: false, rule: "FREQ=DAILY;COUNT=1" });
    waiting = [];
    set("task", id, { ...DAILY, dueDate: "2027-05-01", rule: null });
    confirm();
    undoIt();
    expect(task(id)).toMatchObject({ completed: true, dueDate: "2027-05-01" });
  });

  it("takes it back also if the server gave the change another clock", () => {
    const id = repeating();
    const changeId = complete(id, "2027-03-01");
    const undo = confirm().get(id) ?? undefined;
    const row = rows.get(`task ${id}`)!;
    rows.set(`task ${id}`, { ...row, clocks: { ...row.clocks, dates: writeHlc({ millis: NOON - 60_000, counter: 0, deviceId: "here" }) } });
    act({ action: "undo", input: { id, changeId } }, undo);
    expect(task(id)?.dueDate).toBe("2027-03-01");
    expect(copiesOf(id)).toEqual([]);
  });

  it("does not take it back after the user gave the task other dates", () => {
    const id = repeating();
    const changeId = complete(id, "2027-03-01");
    set("task", id, { ...DAILY, dueDate: "2027-04-01" });
    act({ action: "undo", input: { id, changeId } });
    expect(task(id)?.dueDate).toBe("2027-04-01");
    expect(copiesOf(id)).toHaveLength(1);
  });

  it("says that it cannot be taken back after a move that changed nothing", () => {
    const id = repeating();
    complete(id, "2027-03-01");
    expect(confirm().get(id)).toMatchObject({ copyOf: "2027-03-01" });
    const dates = { ...DAILY, rule: undefined };
    act({ action: "moveOccurrence", input: { id, occurrenceDate: "2027-03-02", ...dates, dueDate: "2027-03-02" } });
    // No clock tells it: the task is as it was.
    expect(show().rows).toEqual(rows);
    expect(show().undos.get(id)).toBeNull();
  });

  it("does not bring back what was completed if the rule starts again before it", () => {
    const id = repeating();
    complete(id, "2027-03-01");
    act({ action: "changeLaterOccurrences", input: { id, occurrenceDate: "2027-03-02", ...DAILY, rule: "FREQ=DAILY;COUNT=5" } });
    expect(task(id)).toMatchObject({ dueDate: "2027-03-02", repeat: { startsOn: "2027-03-01" } });
  });

  it("does not do it twice if the server has it and only the answer is missing", () => {
    const id = repeating();
    act({ action: "changeLaterOccurrences", input: { id, occurrenceDate: "2027-03-01", ...DAILY, rule: "FREQ=DAILY;COUNT=5" } });
    const sent = [...waiting];
    confirm();
    waiting = sent;
    expect(show().rows).toEqual(rows);
    complete(id, "2027-03-01");
    const twice = [...waiting];
    confirm();
    waiting = twice;
    expect(show().rows).toEqual(rows);
  });
});
