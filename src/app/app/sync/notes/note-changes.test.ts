import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { Device } from "../device";
import { screensFrom, type NoteVersion } from "../screen/from-copy";
import { addToNotes, dismissVersion, joinNotes } from "./note-changes";

const HLC = "1734469200000-0000-01939f5e-8c00-7000-8000-000000000001";
const taskId = uuidv7();
let device: Device;
let server: FakeSyncServer;

async function openWith(notes: string, texts: string[]) {
  server.put({ entity: "list", id: uuidv7(), fields: { name: "Inbox", isInbox: true, position: "a0" }, clocks: {} });
  server.put({ entity: "task", id: taskId, fields: { title: "Milk", notes, tags: {}, completed: false, completedAt: null }, clocks: { notes: HLC } });
  for (const [index, text] of texts.entries()) {
    const fields = { taskId, text, hlc: HLC.replace("1734469200000", String(1734469200000 + index)), dismissed: false, createdAt: "2026-01-01T00:00:00.000Z" };
    server.put({ entity: "noteVersion", id: uuidv7(), fields, clocks: {} });
  }
  device = await Device.open(uuidv7(), server, "UTC");
  await device.sync();
}

const versions = (): readonly NoteVersion[] => screensFrom(device.getView().shown)?.noteVersions.get(taskId) ?? [];
const notes = () => device.getView().shown.get(`task ${taskId}`)?.fields.notes;

beforeEach(() => {
  indexedDB = new IDBFactory();
  server = new FakeSyncServer();
  vi.stubGlobal("reportError", vi.fn());
});
afterEach(() => device?.close());

it("shows the versions of a task, the newest first, with the time when they were written", async () => {
  await openWith("Oat milk", ["old", "new"]);
  expect(versions().map(({ text, writtenAt }) => [text, writtenAt.getTime()])).toEqual([["new", 1734469200001], ["old", 1734469200000]]);
});

it("puts a text after the notes and takes the box away, and undoes both", async () => {
  await openWith("Oat milk\n", ["Eggs"]);
  const { outcome, undo } = await addToNotes(device, taskId, versions()[0]!);
  expect([outcome, notes(), versions()]).toEqual(["saved", "Oat milk\n\nEggs", []]);
  expect(await undo?.()).toBe(true);
  expect([notes(), versions().length]).toEqual(["Oat milk\n", 1]);
});

it("does not undo over what was written since", async () => {
  await openWith("Oat milk", ["Eggs"]);
  const { undo } = await addToNotes(device, taskId, versions()[0]!);
  await device.add({ entity: "task", entityId: taskId, fields: { notes: "Newer" }, basedOn: null });
  expect(await undo?.()).toBe(false);
  expect(notes()).toBe("Newer");
});

it("changes nothing if the notes would be too long", async () => {
  await openWith("a".repeat(19_990), ["b".repeat(9)]);
  expect(await addToNotes(device, taskId, versions()[0]!)).toEqual({ outcome: "too_long" });
  expect([String(notes()).length, versions().length, device.getView().waiting]).toEqual([19_990, 1, []]);
  // With the empty line between them, eight more just fit.
  expect(joinNotes("a".repeat(19_990), "b".repeat(8))).toHaveLength(20_000);
});

it("dismisses a version, and brings it back", async () => {
  await openWith("", ["Eggs"]);
  const [version] = versions();
  expect(await dismissVersion(device, version!, true)).toBe(true);
  expect(versions()).toEqual([]);
  expect(await dismissVersion(device, version!, false)).toBe(true);
  expect(versions()).toHaveLength(1);
});

it("keeps the name of what a change is about, though the thing is gone before the answer comes", async () => {
  await openWith("", []);
  server.results.set("Bread", (id) => ({ id, status: "rejected", code: "gone" }));
  server.during = async () => server.put({ entity: "task", id: taskId, gone: true });
  await device.add({ entity: "task", entityId: taskId, fields: { title: "Bread" }, basedOn: null });
  await vi.waitFor(() => expect(device.getView().problems).toMatchObject([{ about: "Milk", code: "gone", change: { fields: { title: "Bread" } } }]));
  await device.dismissProblem(device.getView().problems[0]!.change.id);
  expect(device.getView().problems).toEqual([]);
  await device.sync();
});
