import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { openDB } from "idb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { Device } from "./device";
import { databaseName, type NewChange } from "./device-db";
import { DeviceStore } from "./device-store";

const task = (title: string): NewChange => ({ entity: "task", entityId: uuidv7(), fields: { title }, basedOn: null });
const titles = (device: Device) => [...device.getView().rows.values()].map((row) => row.fields.title).sort();

let server: FakeSyncServer;
let user: string;
let open: Device[];
/** Only browsers have it. */
const reported = vi.fn();

beforeEach(() => {
  indexedDB = new IDBFactory();
  server = new FakeSyncServer();
  // Locks and channels have the user in their name.
  user = uuidv7();
  open = [];
  vi.stubGlobal("reportError", reported);
});

afterEach(() => {
  open.forEach((device) => device.close());
  expect(reported).not.toHaveBeenCalled();
});

async function tab(): Promise<Device> {
  const device = await Device.open(user, server, "Europe/London");
  open.push(device);
  return device;
}

describe("two tabs", () => {
  it("show the same waiting changes at once, without the server", async () => {
    const [left, right] = [await tab(), await tab()];
    server.failures.push("unreachable");
    const [added] = await left.add(task("a"));
    await vi.waitFor(() => expect(right.getView().waiting).toMatchObject([{ change: { id: added?.id } }]));
    await left.sync();
  });

  it("hold the same rows, and send nothing twice", async () => {
    const [left, right] = [await tab(), await tab()];
    await Promise.all([left.add(task("a")), right.add(task("b")), left.add(task("c")), right.add(task("d"))]);
    await Promise.all([left.sync(), right.sync()]);
    for (const device of [left, right]) {
      await vi.waitFor(() => {
        expect(titles(device)).toEqual(["a", "b", "c", "d"]);
        expect(device.getView().waiting).toEqual([]);
      });
    }
    const sent = server.pushed.flat();
    expect(sent).toHaveLength(4);
    expect(new Set(sent).size).toBe(4);
  });

  it("go on when the one that sends is closed", async () => {
    const [left, right] = [await tab(), await tab()];
    server.failures.push("unreachable");
    await left.add(task("a"));
    await left.sync();
    left.close();
    await right.sync();
    expect(titles(right)).toEqual(["a"]);
  });
});

describe("a tab", () => {
  it("opens with what was there before", async () => {
    const before = await tab();
    await before.add(task("a"));
    await before.sync();
    before.close();
    const after = await tab();
    expect(after.getView()).toMatchObject({ isComplete: true, waiting: [] });
    expect(titles(after)).toEqual(["a"]);
  });

  it("syncs once more for what is asked during a sync", async () => {
    const device = await tab();
    await device.sync();
    const count = server.pulled.length;
    await Promise.all([device.sync(), device.sync(), device.sync()]);
    expect(server.pulled.length).toBe(count + 2);
  });

  it("says why it could not sync, and that it can again", async () => {
    const device = await tab();
    server.failures.push("signed_out");
    await device.sync();
    expect(device.getView().status).toBe("signed_out");
    await device.sync();
    expect(device.getView().status).toBe("done");
  });

  it("shows what is new again after the database failed once", async () => {
    const device = await tab();
    vi.spyOn(DeviceStore.prototype, "read").mockRejectedValueOnce(new Error("The disk is full"));
    await expect(device.refresh()).rejects.toThrow("The disk is full");
    await device.add(task("a"));
    await device.sync();
    expect(titles(device)).toEqual(["a"]);
  });

  it("can be closed in the middle of a sync", async () => {
    const device = await tab();
    server.during = async () => device.close();
    await expect(device.sync()).resolves.toBeNull();
  });

  it("lets go of the database for a newer version of Daybook, with its changes kept", async () => {
    const device = await tab();
    server.failures.push("unreachable");
    await device.add(task("a"));
    await device.sync();
    const newer = await openDB(databaseName(user), 2);
    expect(device.getView().status).toBe("closed");
    expect(await newer.count("outbox")).toBe(1);
    newer.close();
  });
});
