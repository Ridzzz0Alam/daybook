import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { type Actions, ActionSwitch } from "../actions/action-switch";
import { completing } from "../tasks/store/repeat-state";
import { TaskStore } from "../tasks/store/task-store";
import { Device } from "./device";
import { takeOver } from "./take-over";

const INBOX = uuidv7();
const TASK = uuidv7();
const inbox = { name: "Inbox", position: "a0", folderId: null, view: "list", isInbox: true, trashed: false, deletedAt: null, trashedWith: null };
const NO_DATES = { dueDate: null, dueAt: null, startDate: null, startAt: null, timeZone: null };
const task = {
  ...{ title: "Milk", notes: "", priority: 0, listId: INBOX, parentId: null, columnId: null, position: "a0", tags: {}, ...NO_DATES },
  ...{ rule: null, completed: false, completedAt: null, trashed: false, deletedAt: null, trashedWith: null, occurrenceDate: null, repeatOf: null },
};

let server: FakeSyncServer;
let user: string;
let store: TaskStore;
let actionSwitch: ActionSwitch;
let stops: (() => void)[];
const onServer = vi.fn();

beforeEach(() => {
  indexedDB = new IDBFactory();
  vi.stubGlobal("reportError", (error: unknown) => {
    throw error;
  });
  onServer.mockReset().mockResolvedValue({ status: "saved" });
  server = new FakeSyncServer();
  server.put({ entity: "list", id: INBOX, fields: inbox, clocks: {} });
  server.put({ entity: "task", id: TASK, fields: task, clocks: {} });
  user = uuidv7();
  store = new TaskStore();
  actionSwitch = new ActionSwitch({ changeTask: onServer, markCompleted: onServer } as unknown as Actions);
  stops = [];
});

afterEach(() => stops.forEach((stop) => stop()));

async function start(isFrame = false): Promise<Device> {
  const device = await Device.open(user, server, "UTC");
  stops.push(takeOver(device, { store, actionSwitch, server: actionSwitch.actions, isFrame }, () => "UTC").stop, () => device.close());
  return device;
}

const title = () => store.getView().tasks.get(TASK)?.title;

describe("the screens", () => {
  it("show the copy once it has synced, and then every change of it", async () => {
    const device = await start();
    expect(store.getCopy()).toBeNull();
    await vi.waitFor(() => expect(title()).toBe("Milk"));

    expect(await actionSwitch.actions.changeTask({ id: TASK, title: "Bread" })).toEqual({ status: "saved" });
    expect(title()).toBe("Bread");
    expect(onServer).not.toHaveBeenCalled();
    await device.sync();
    expect(title()).toBe("Bread");
  });

  it("show a complete copy at once in the frame, without asking the server", async () => {
    const first = await start();
    await first.sync();
    store = new TaskStore();
    server.failures.push(...Array<"unreachable">(20).fill("unreachable"));
    await start(true);
    expect(title()).toBe("Milk");
  });

  it("wait in the frame until the copy is complete", async () => {
    server.failures.push("unreachable");
    const device = await start(true);
    expect(store.getCopy()).toBeNull();
    await device.sync();
    await vi.waitFor(() => expect(title()).toBe("Milk"), { timeout: 5_000 });
  });

  it("wait for a change that the server is still saving, and for a sync after it", async () => {
    const { promise, resolve: answer } = Promise.withResolvers();
    onServer.mockReturnValue(promise);
    const change = actionSwitch.actions.changeTask({ id: TASK, title: "Bread" });
    const device = await start();
    await device.sync();
    expect(store.getCopy()).toBeNull();

    server.put({ entity: "task", id: TASK, fields: { ...task, title: "Bread" }, clocks: {} });
    answer({ status: "saved" });
    await change;
    await vi.waitFor(() => expect(store.getCopy()).not.toBeNull(), { timeout: 5_000 });
    expect(title()).toBe("Bread");
  });

  it("show a complete copy without the server, unless something was saved from this page", async () => {
    const before = await start();
    await vi.waitFor(() => expect(store.getCopy()).not.toBeNull());
    before.close();

    store = new TaskStore();
    actionSwitch = new ActionSwitch({ changeTask: onServer, markCompleted: onServer } as unknown as Actions);
    server.failures.push(...Array<"unreachable">(20).fill("unreachable"));
    await start();
    await vi.waitFor(() => expect(title()).toBe("Milk"));

    store = new TaskStore();
    actionSwitch = new ActionSwitch({ changeTask: onServer, markCompleted: onServer } as unknown as Actions);
    await actionSwitch.actions.changeTask({ id: TASK, title: "Bread" });
    const device = await start();
    await device.sync();
    await device.sync();
    expect(store.getCopy()).toBeNull();
    device.close();

    // The user heard that this one was not saved.
    actionSwitch = new ActionSwitch({ changeTask: onServer, markCompleted: onServer } as unknown as Actions);
    onServer.mockRejectedValue(new Error("no connection"));
    await expect(actionSwitch.actions.changeTask({ id: TASK, title: "Bread" })).rejects.toThrow();
    await start();
    await vi.waitFor(() => expect(title()).toBe("Milk"));
  });
});

it("a change that is being saved stays on top of the copy from before it, so nothing shows twice", async () => {
  const device = await start();
  await vi.waitFor(() => expect(store.getCopy()).not.toBeNull());
  server.failures.push("unreachable", "unreachable");
  let finish = () => {};
  const saving = store.save(completing(TASK, new Date()), async () => {
    const result = await actionSwitch.actions.markCompleted({ id: TASK });
    await new Promise<void>((resolve) => (finish = resolve));
    return result;
  });
  await vi.waitFor(() => expect(device.getView().shown.get(`task ${TASK}`)?.fields.completed).toBe(true));
  expect(store.getView().lists.get(INBOX)).toMatchObject({ openCount: 0, completedCount: 1 });
  finish();
  expect(await saving).toBe("saved");
  expect(store.getView().lists.get(INBOX)).toMatchObject({ openCount: 0, completedCount: 1 });
});

it("nothing is sent about a row whose id is only a guess, but a title may look like one", async () => {
  const device = await start();
  await vi.waitFor(() => expect(store.getCopy()).not.toBeNull());
  const fields = { title: "guess who", listId: INBOX, parentId: null, columnId: null, position: "a1" };
  const add = (change: object) => device.propose({ entity: "task", entityId: uuidv7(), fields, basedOn: null, ...change });
  expect(await add({ entityId: "guess x" })).toBeNull();
  expect(await add({ fields: { ...fields, parentId: "guess x" } })).toBeNull();
  expect(await add({})).toHaveLength(1);
});
