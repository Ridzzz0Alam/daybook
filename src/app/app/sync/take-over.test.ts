import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { ActionGate } from "../actions/action-gate";
import type { ServerActions } from "../actions/actions";
import { completing } from "../tasks/store/repeat-state";
import { TaskStore } from "../tasks/store/task-store";
import { Device } from "./device";
import { DeviceStore } from "./device-store";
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
let gate: ActionGate;
let stops: (() => void)[];
const NO_SERVER = {} as ServerActions;

beforeEach(() => {
  indexedDB = new IDBFactory();
  vi.stubGlobal("reportError", (error: unknown) => {
    throw error;
  });
  server = new FakeSyncServer();
  server.put({ entity: "list", id: INBOX, fields: inbox, clocks: {} });
  server.put({ entity: "task", id: TASK, fields: task, clocks: {} });
  user = uuidv7();
  store = new TaskStore();
  gate = new ActionGate();
  stops = [];
});

afterEach(() => stops.forEach((stop) => stop()));

async function start(isFrame = false): Promise<Device> {
  const device = await Device.open(user, server, "UTC");
  stops.push(takeOver(device, { store, gate, server: NO_SERVER, isFrame }, () => "UTC").stop, () => device.close());
  return device;
}

const title = () => store.getView().tasks.get(TASK)?.title;

describe("the screens", () => {
  it("show the copy once it has synced, and then every change of it", async () => {
    const device = await start();
    expect(store.getCopy()).toBeNull();
    await vi.waitFor(() => expect(title()).toBe("Milk"));

    expect(await gate.actions.changeTask({ id: TASK, title: "Bread" })).toEqual({ status: "saved" });
    expect(title()).toBe("Bread");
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
    await vi.waitFor(() => expect(gate.getView().problem).toBe("unreachable"));
    expect(store.getCopy()).toBeNull();
    await device.sync();
    await vi.waitFor(() => expect(title()).toBe("Milk"));
  });

  it("show a complete copy if the server cannot be reached, and changes go there", async () => {
    const before = await start();
    await vi.waitFor(() => expect(store.getCopy()).not.toBeNull());
    before.close();

    store = new TaskStore();
    gate = new ActionGate();
    server.failures.push(...Array<"unreachable">(20).fill("unreachable"));
    const change = gate.actions.changeTask({ id: TASK, title: "Bread" });
    const device = await start();
    expect(await change).toEqual({ status: "saved" });
    expect(title()).toBe("Bread");
    expect(device.getView().waiting).toHaveLength(1);
  });
});

describe("a change that was made before there is a copy", () => {
  it("waits for it, and is then kept on the device", async () => {
    const change = gate.actions.changeTask({ id: TASK, title: "Bread" });
    expect(gate.isHolding).toBe(true);
    const device = await start();
    expect(await change).toEqual({ status: "saved" });
    expect(gate.isHolding).toBe(false);
    expect(title()).toBe("Bread");
    await device.sync();
    expect(device.getView().rows.get(`task ${TASK}`)?.fields.title).toBe("Bread");
  });

  it.each(["unreachable", "signed_out", "update_needed"] as const)("is refused if the download ends with %s", async (failure) => {
    server.failures.push(failure);
    const change = gate.actions.changeTask({ id: TASK, title: "Bread" });
    const refused = expect(change).rejects.toThrow(failure);
    await start();
    await refused;
    expect(gate.getView()).toMatchObject({ problem: failure, hasRefused: true, heldSince: null });
    expect(store.getCopy()).toBeNull();
  });

  it("is refused if the device cannot store the download, and is saved when the user tries again", async () => {
    vi.stubGlobal("reportError", vi.fn());
    const savePulled = vi.spyOn(DeviceStore.prototype, "savePulled").mockRejectedValue(new DOMException("full", "QuotaExceededError"));
    const refused = expect(gate.actions.changeTask({ id: TASK, title: "Bread" })).rejects.toThrow("storage");
    const device = await start();
    await refused;
    const downloads = savePulled.mock.calls.length;
    await new Promise((next) => setTimeout(next, 100));
    expect(savePulled).toHaveBeenCalledTimes(downloads);

    savePulled.mockRestore();
    expect(await gate.actions.changeTask({ id: TASK, title: "Bread" })).toEqual({ status: "saved" });
    expect(gate.getView().problem).toBeNull();
    expect(device.getView().isComplete).toBe(true);
    expect(title()).toBe("Bread");
  });

  it("is refused if a newer page takes the database over", async () => {
    server.failures.push("unreachable");
    const device = await start();
    await vi.waitFor(() => expect(gate.getView().problem).toBe("unreachable"));
    device.close();
    await vi.waitFor(() => expect(gate.getView().problem).toBe("update_needed"));
    await new Promise((next) => setTimeout(next));
    await expect(gate.actions.changeTask({ id: TASK, title: "Bread" })).rejects.toThrow("update_needed");
  });

  it("can be made again as soon as a later sync has downloaded everything", async () => {
    server.failures.push("unreachable");
    const device = await start();
    await vi.waitFor(() => expect(gate.getView().problem).toBe("unreachable"));
    await device.sync();
    await vi.waitFor(() => expect(gate.getView().problem).toBeNull());
    expect(await gate.actions.changeTask({ id: TASK, title: "Bread" })).toEqual({ status: "saved" });
  });
});

it("a change that is being saved stays on top of the copy from before it, so nothing shows twice", async () => {
  const device = await start();
  await vi.waitFor(() => expect(store.getCopy()).not.toBeNull());
  server.failures.push("unreachable", "unreachable");
  let finish = () => {};
  const saving = store.save(completing(TASK, new Date()), async () => {
    const result = await gate.actions.markCompleted({ id: TASK });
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
