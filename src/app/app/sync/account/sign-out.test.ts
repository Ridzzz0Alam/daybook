import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { FakeSyncServer } from "@/test/fake-sync-server";
import { Device } from "../device";
import { databaseName, type NewChange } from "../device-db";
import { readProfile, saveProfile } from "../offline/profile";
import { finishLeaving, forgetOffline, startLeaving, watchAccount } from "./account";
import { signOut, type SignOutSteps } from "./sign-out";

const task = (title: string, entityId = uuidv7()): NewChange => ({ entity: "task", entityId, fields: { title }, basedOn: null });

let server: FakeSyncServer;
let user: string;
let open: Device[];
let stored: Map<string, string>;

beforeEach(() => {
  indexedDB = new IDBFactory();
  server = new FakeSyncServer();
  user = uuidv7();
  open = [];
  stored = new Map();
  vi.stubGlobal("reportError", vi.fn());
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
});

afterEach(() => open.forEach((device) => device.close()));

async function tab(userId = user): Promise<Device> {
  const device = await Device.open(userId, server, "Europe/London");
  open.push(device);
  return device;
}

const steps = (part: Partial<SignOutSteps> = {}): SignOutSteps => ({
  settle: async () => null,
  confirmLoss: vi.fn(async () => true),
  endSession: vi.fn(async () => true),
  ...part,
});

const databases = async () => (await indexedDB.databases()).map(({ name }) => name);
const failing = (count: number) => server.failures.push(...Array<"unreachable">(count).fill("unreachable"));

/** Adds a change that cannot be sent. */
async function addOffline(device: Device, title: string) {
  failing(1);
  await device.add(task(title));
  await vi.waitFor(() => expect(server.failures).toEqual([]));
}

describe("signing out", () => {
  it("sends what waits first, and leaves nothing on the device", async () => {
    const device = await tab();
    await addOffline(device, "a");
    const given = steps();
    expect(await signOut(user, device, given)).toEqual({ end: "left" });
    expect(server.entries.size).toBe(1);
    expect(given.confirmLoss).not.toHaveBeenCalled();
    expect(await databases()).toEqual([]);
    expect(stored.size).toBe(0);
  });

  it("asks before changes are lost, and keeps everything if the answer is no", async () => {
    const device = await tab();
    await addOffline(device, "a");
    failing(1);
    const given = steps({ confirmLoss: vi.fn(async () => false) });
    expect(await signOut(user, device, given)).toEqual({ end: "cancelled" });
    expect(given.confirmLoss).toHaveBeenCalledWith(1);
    expect(given.endSession).not.toHaveBeenCalled();
    expect(stored.size).toBe(0);
    await device.add(task("b"));
    await device.sync();
    expect(server.entries.size).toBe(2);
  });

  it("goes on after a session that ended already, if the user agrees", async () => {
    const device = await tab();
    server.failures.push("signed_out");
    await device.add(task("a"));
    await vi.waitFor(() => expect(server.failures).toEqual([]));
    server.failures.push("signed_out");
    const given = steps();
    expect(await signOut(user, device, given)).toEqual({ end: "left" });
    expect(given.confirmLoss).toHaveBeenCalledWith(1);
    expect(await databases()).toEqual([]);
  });

  it("does not ask the server for anything if nothing waits", async () => {
    const device = await tab();
    failing(1);
    expect(await signOut(user, device, steps())).toEqual({ end: "left" });
    expect(server.failures).toHaveLength(1);
  });

  it("keeps the copy if the session could not be ended", async () => {
    const device = await tab();
    for (const endSession of [async () => false, () => Promise.reject(new Error("offline"))]) {
      expect(await signOut(user, device, steps({ endSession }))).toMatchObject({ message: "Could not sign out. Please try again." });
    }
    expect(stored.size).toBe(0);
    expect(await databases()).toEqual([databaseName(user)]);
    expect(await device.add(task("a"))).toHaveLength(1);
    await device.sync();
  });

  it("stops if text could not be saved, and says where that is", async () => {
    const device = await tab();
    const given = steps({ settle: async () => ({ field: "notes", task: "Buy milk" }) });
    const message = "The notes of “Buy milk” are not saved. Open the task and shorten or clear them, then sign out again.";
    expect(await signOut(user, device, given)).toEqual({ end: "stopped", message });
    expect(given.endSession).not.toHaveBeenCalled();
  });

  it("stops for text that was typed while it was sending", async () => {
    const device = await tab();
    const settle = vi.fn<SignOutSteps["settle"]>().mockResolvedValueOnce(null).mockResolvedValueOnce({ field: "title", task: "Milk" });
    const given = steps({ settle });
    expect(await signOut(user, device, given)).toMatchObject({ end: "stopped" });
    expect(given.endSession).not.toHaveBeenCalled();
    expect(await device.add(task("a"))).toHaveLength(1);
    await device.sync();
  });

  it("stops for text that another tab could not save", async () => {
    const device = await tab();
    const other = new BroadcastChannel("daybook-account");
    other.onmessage = ({ data }) => {
      if (data.kind === "any_unsaved") other.postMessage({ kind: "unsaved", userId: user, text: { field: "notes", task: "Milk" } });
    };
    const message = "The notes of “Milk” are not saved in another tab. Open the task and shorten or clear them, then sign out again.";
    expect(await signOut(user, device, steps())).toEqual({ end: "stopped", message });
    other.close();
    expect(await signOut(user, device, steps())).toEqual({ end: "left" });
  });

  it("stops for text that was typed in another tab while it was sending", async () => {
    const device = await tab();
    await addOffline(device, "Milk");
    const other = new BroadcastChannel("daybook-account");
    let asked = 0;
    other.onmessage = ({ data }) => {
      if (data.kind !== "any_unsaved") return;
      asked += 1;
      if (asked === 2) other.postMessage({ kind: "unsaved", userId: user, text: { field: "title", task: "Milk" } });
    };
    const given = steps();
    expect(await signOut(user, device, given)).toMatchObject({ end: "stopped" });
    expect(asked).toBe(2);
    expect(given.endSession).not.toHaveBeenCalled();
    expect(await databases()).toEqual([databaseName(user)]);
    other.close();
  });

  it("stops if a change is refused just then, says which one, and works the next time", async () => {
    const device = await tab();
    await addOffline(device, "Milk");
    server.results.set("Milk", (id) => ({ id, status: "rejected", code: "gone" }));
    const given = steps();
    const message = "A change to “Milk” could not be saved. Open “1 problem” to see why and to copy your text, then sign out again.";
    expect(await signOut(user, device, given)).toEqual({ end: "stopped", message });
    expect(given.endSession).not.toHaveBeenCalled();
    expect(await signOut(user, device, given)).toEqual({ end: "left" });
  });

  it("lets no tab write from the moment when changes are counted", async () => {
    const [device, other] = [await tab(), await tab()];
    const tries: Promise<unknown>[] = [];
    const endSession = async () => {
      tries.push(expect(other.add(task("late"))).rejects.toThrow(), expect(device.add(task("late"))).rejects.toThrow());
      await Promise.all(tries);
      expect(await signOut(user, other, steps())).toMatchObject({ message: "Another tab is signing out. Go on there, or close that tab and sign out here again." });
      return true;
    };
    expect(await signOut(user, device, steps({ endSession }))).toEqual({ end: "left" });
    expect(tries).toHaveLength(2);
    expect(other.getView().status).toBe("closed");
    expect(await databases()).toEqual([]);
  });

  it("works in a browser that cannot keep a copy", async () => {
    expect(await signOut(user, null, steps())).toEqual({ end: "left" });
  });
});

describe("a sign-out that was interrupted", () => {
  it("before the user agreed is forgotten: the next change is kept", async () => {
    const device = await tab();
    // The tab was closed: the database still says so, but nobody holds the lock.
    const store = (device as unknown as { store: { setBlocked(isBlocked: boolean): Promise<void> } }).store;
    await store.setBlocked(true);
    expect(await device.add(task("a"))).toHaveLength(1);
    await device.sync();
  });

  it("does not take what another tab writes afterwards", async () => {
    const device = await tab();
    const store = (device as unknown as { store: { setBlocked(isBlocked: boolean): Promise<void> } }).store;
    await store.setBlocked(true);
    startLeaving(user);
    await addOffline(device, "written later");
    expect(await finishLeaving(user)).toBe(false);
    expect(device.getView().waiting).toHaveLength(1);
    expect(await databases()).toEqual([databaseName(user)]);
  });

  it("before the server was reached has to end the session first", async () => {
    (await tab()).close();
    startLeaving(user);
    expect(await finishLeaving(user)).toBe(true);
    expect(await databases()).toEqual([databaseName(user)]);
  });

  it("when nobody or somebody else is signed in now, only has to delete the copy", async () => {
    for (const signedInAs of [null, uuidv7()]) {
      (await tab()).close();
      startLeaving(user);
      expect(await finishLeaving(signedInAs)).toBe(false);
      expect(await databases()).toEqual([]);
      expect(stored.size).toBe(0);
    }
  });

  it("without a connection deletes the copy at once, and still has to end the session later", async () => {
    (await tab()).close();
    saveProfile({ userId: user, timeZone: "UTC", weekStart: 1, timeZoneStored: true, locale: "en-GB" });
    startLeaving(user);
    await forgetOffline();
    await forgetOffline();
    expect(await databases()).toEqual([]);
    expect(readProfile()).toBeNull();
    expect(await finishLeaving(user)).toBe(true);
  });

  it("while the copy was being deleted does not end a new session of the same user", async () => {
    (await tab()).close();
    stored.set("daybook-leaving", JSON.stringify({ [user]: "ended" }));
    expect(await finishLeaving(user)).toBe(false);
    expect(await databases()).toEqual([]);
  });

  it("leaves the copy of somebody else alone", async () => {
    const other = uuidv7();
    (await tab(other)).close();
    (await tab()).close();
    startLeaving(user);
    await finishLeaving(null);
    expect(await databases()).toEqual([databaseName(other)]);
  });

  it("is not confused by what something else wrote", async () => {
    for (const text of ["no json", "null", '{"a":1}']) {
      stored.set("daybook-leaving", text);
      expect(await finishLeaving(user)).toBe(false);
    }
  });
});

describe("other tabs", () => {
  /** What another tab says. A page never hears itself. */
  async function say(message: object) {
    const channel = new BroadcastChannel("daybook-account");
    channel.postMessage(message);
    await new Promise((next) => setTimeout(next, 50));
    channel.close();
  }

  it("hear at once who signed in or out", async () => {
    const heard = { onLeft: vi.fn(), onOther: vi.fn(), unsaved: () => null };
    const stop = watchAccount(user, heard);
    await say({ kind: "here", userId: user });
    await say({ kind: "left", userId: "somebody" });
    expect(heard.onLeft).not.toHaveBeenCalled();
    expect(heard.onOther).not.toHaveBeenCalled();
    await say({ kind: "here", userId: "somebody" });
    expect(heard.onOther).toHaveBeenCalledTimes(1);
    await say({ kind: "left", userId: user });
    expect(heard.onLeft).toHaveBeenCalledTimes(1);
    stop();
    await say({ kind: "left", userId: user });
    expect(heard.onLeft).toHaveBeenCalledTimes(1);
  });
});
