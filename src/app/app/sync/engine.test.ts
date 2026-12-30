import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { FakeSyncServer } from "@/test/fake-sync-server";
import type { NewChange } from "./device-db";
import { DeviceStore } from "./device-store";
import { SyncEngine } from "./engine";

const USER = "0193a000-0000-7000-8000-0000000000aa";
const task = (title: string, id = uuidv7()): NewChange => ({ entity: "task", entityId: id, fields: { title }, basedOn: null });

let server: FakeSyncServer;
let now: number;

beforeEach(() => {
  indexedDB = new IDBFactory();
  server = new FakeSyncServer();
  now = Date.now();
});

async function open(mostChanges?: number) {
  const store = await DeviceStore.open(USER, { now: () => now });
  return { store, engine: new SyncEngine(store, server, { now: () => now, changed: () => {}, mostChanges }) };
}

const titles = async (store: DeviceStore) => [...(await store.read()).blocks.values()].flat().map((row) => row.fields.title ?? row.fields.name).sort();
const waiting = async (store: DeviceStore) => (await store.read()).waiting.map(({ change }) => ("entity" in change ? change.fields.title : change.action));

describe("changes that wait", () => {
  it("survive a closed page, and are sent in their order by the next one", async () => {
    const first = await open();
    const added = await first.store.add([task("a"), task("b")]);
    added.push(...(await first.store.add([task("c")])));
    first.store.close();

    const { store, engine } = await open();
    expect(await waiting(store)).toEqual(["a", "b", "c"]);
    expect(await engine.run()).toBe("done");
    expect(server.pushed).toEqual([added.map((change) => change.id)]);
    expect(await waiting(store)).toEqual([]);
    expect(await titles(store)).toEqual(["a", "b", "c"]);
  });

  it("get clocks in their order, also from two pages at once", async () => {
    const [left, right] = [await open(), await open()];
    const added = (await Promise.all([left, right, left, right].map(({ store }) => store.add([task("x"), task("y")])))).flat();
    const { waiting: kept } = await left.store.read();
    const clocks = kept.map(({ change }) => change.hlc);
    expect(clocks).toEqual([...clocks].sort());
    expect(new Set(clocks).size).toBe(added.length);
  });

  it("are sent again with the same ids if the answer is lost, and count once", async () => {
    const { store, engine } = await open();
    await store.add([task("a")]);
    server.failures.push("lost");
    expect(await engine.run()).toBe("unreachable");
    expect(await waiting(store)).toEqual(["a"]);
    expect(await engine.run()).toBe("done");
    expect(server.pushed[0]).toEqual(server.pushed[1]);
    expect(server.answers.size).toBe(1);
  });

  it("are no reason to say that the server is away if another tab got the answer first", async () => {
    const { store, engine } = await open();
    await store.add([task("a")]);
    server.during = async () => {
      server.during = async () => {};
      expect(await (await open()).engine.run()).toBe("done");
    };
    expect(await engine.run()).toBe("done");
    expect(await titles(store)).toEqual(["a"]);
    expect(await waiting(store)).toEqual([]);
  });

  it("stay until the copy has them", async () => {
    const { store, engine } = await open();
    await store.add([task("a")]);
    server.failures.push(null, "unreachable");
    expect(await engine.run()).toBe("unreachable");
    expect((await store.read()).waiting).toMatchObject([{ answered: true }]);
    await engine.run();
    expect((await store.read()).waiting).toEqual([]);
    expect(server.pushed).toHaveLength(1);
  });

  it("that were made while others are sent go with the next request", async () => {
    const { store, engine } = await open();
    await store.add([task("a")]);
    server.during = async () => {
      server.during = async () => {};
      await store.add([task("b")]);
    };
    expect(await engine.run()).toBe("done");
    expect(server.pushed.map((ids) => ids.length)).toEqual([1, 1]);
    expect(await titles(store)).toEqual(["a", "b"]);
  });

  it("that are refused become problems and do not stop the next", async () => {
    const { store, engine } = await open();
    server.results.set("gone", (id) => ({ id, status: "rejected", code: "gone" }));
    await store.add([task("gone"), task("b")]);
    expect(await engine.run()).toBe("done");
    expect(await titles(store)).toEqual(["b"]);
    expect((await store.read()).problems).toMatchObject([{ code: "gone", change: { fields: { title: "gone" } } }]);
  });

  it("that make the server refuse a whole request are found, and the others arrive", async () => {
    const { store, engine } = await open();
    const [, bad] = await store.add([task("a"), task("bad"), task("c"), task("d")]);
    const push = server.push.bind(server);
    server.push = (batch) =>
      batch.changes.some((change) => change.id === bad?.id) ? Promise.resolve({ ok: false, error: "refused" }) : push(batch);
    expect(await engine.run()).toBe("done");
    expect(await titles(store)).toEqual(["a", "c", "d"]);
    // "a" alone, while it looks for the bad one. The rest goes together again.
    expect(server.pushed.map((ids) => ids.length)).toEqual([1, 2]);
    expect((await store.read()).problems).toMatchObject([{ code: "invalid", change: { id: bad?.id } }]);
  });

  it("do not go into one request if they are too large for it", async () => {
    const { store, engine } = await open();
    const notes = (letter: string): NewChange => ({ entity: "task", entityId: uuidv7(), fields: { title: letter, notes: letter.repeat(400_000) }, basedOn: null });
    await store.add([notes("a"), notes("b"), notes("c")]);
    await engine.run();
    expect(server.pushed.map((ids) => ids.length)).toEqual([2, 1]);
  });

  it("use the id of the tag that a new one became", async () => {
    const { store, engine } = await open(1);
    const [made, real, id] = [uuidv7(), uuidv7(), uuidv7()];
    server.results.set("home", (change) => ({ id: change, status: "merged", mergedInto: real }));
    server.failures.push(null, "unreachable");
    await store.add([
      { entity: "tag", entityId: made, fields: { name: "home" }, basedOn: null },
      { entity: "task", entityId: id, fields: { tags: { [made]: true } }, basedOn: null },
      { entity: "tag", entityId: made, fields: { name: "house" }, basedOn: null },
      { action: "deleteTag", input: { id: made } },
    ]);
    await engine.run();
    expect((await store.read()).waiting.slice(1)).toMatchObject([
      { change: { entityId: id, fields: { tags: { [real]: true } } } },
      { change: { entityId: real } },
      { change: { input: { id: real } } },
    ]);
  });

  it("use that id also if the same answer was for them", async () => {
    const { store, engine } = await open();
    const [made, real] = [uuidv7(), uuidv7()];
    server.results.set("home", (change) => ({ id: change, status: "merged", mergedInto: real }));
    server.failures.push(null, "unreachable");
    await store.add([
      { entity: "tag", entityId: made, fields: { name: "home" }, basedOn: null },
      { entity: "task", entityId: uuidv7(), fields: { tags: { [made]: true } }, basedOn: null },
    ]);
    await engine.run();
    expect((await store.read()).waiting[1]).toMatchObject({ answered: true, change: { fields: { tags: { [real]: true } } } });
  });

  it.each(["signed_out", "other_user", "update_needed"] as const)("are kept if the server says %s", async (failure) => {
    const { store, engine } = await open();
    await store.add([task("a")]);
    server.failures.push(failure);
    expect(await engine.run()).toBe(failure);
    expect(await waiting(store)).toEqual(["a"]);
  });

  it("get new clocks before they are sent, once the device learns that its clock was wrong", async () => {
    const real = now;
    now = real + 86_400_000;
    server.time = () => real;
    const { store, engine } = await open(1);
    const id = uuidv7();
    await store.add([task("first", id), task("second", id), task("third", id)]);
    expect(await engine.run()).toBe("done");
    // The first request had to go out before the device could know. The others are later than what the server made of it.
    expect(await titles(store)).toEqual(["third"]);
    expect((await store.read()).state).toMatchObject({ isClockWrong: false, offset: -86_400_000 });
    const [last] = await store.add([task("fourth", id)]);
    expect(Number(last?.hlc.slice(0, 13))).toBe(real);
  });

  it("are not sent with a wrong clock if the connection is lost before the pull", async () => {
    const real = now;
    now = real + 86_400_000;
    server.time = () => real;
    const { store, engine } = await open(1);
    await store.add([task("a"), task("b")]);
    server.failures.push(null, "unreachable", "unreachable");
    expect(await engine.run()).toBe("unreachable");
    expect(await engine.run()).toBe("unreachable");
    expect(server.pushed).toHaveLength(1);
    expect(await engine.run()).toBe("done");
    expect(await titles(store)).toEqual(["a", "b"]);
  });
});

describe("the copy", () => {
  const row = (title: string, id = uuidv7()) => ({ entity: "task" as const, id, fields: { title }, clocks: { title: "1700000000000-0000-b" } });

  it("is only there once it is whole, and goes on after a lost connection", async () => {
    for (const title of ["a", "b", "c"]) server.put(row(title));
    server.pageSize = 1;
    server.failures.push(null, "unreachable");
    const { store, engine } = await open();
    expect(await engine.run()).toBe("unreachable");
    expect((await store.read()).state.cursor).toBeNull();
    expect(await titles(store)).toEqual([]);
    expect(await engine.run()).toBe("done");
    expect(server.pulled).toEqual([null, "1", "1", "2"]);
    expect(await titles(store)).toEqual(["a", "b", "c"]);
  });

  it("takes over what changed and what is gone", async () => {
    const [kept, gone] = [row("a"), row("b")];
    server.put(kept);
    server.put(gone);
    const { store, engine } = await open();
    await engine.run();
    server.put({ ...kept, fields: { title: "a2" } });
    server.put({ entity: "task", id: gone.id, gone: true });
    await engine.run();
    expect(await titles(store)).toEqual(["a2"]);
  });

  it("is loaded again if the device was away too long. The old one and the waiting changes stay meanwhile", async () => {
    const lost = row("deleted long ago");
    server.put(lost);
    const { store, engine } = await open();
    await engine.run();
    server.entries.clear();
    server.put(row("b"));
    server.put(row("c"));
    server.pageSize = 1;
    await store.add([task("mine")]);
    // The push goes through, the cursor is too old, the first page arrives, and then the connection is gone.
    server.failures.push(null, "cursor_expired", null, "unreachable");
    expect(await engine.run()).toBe("unreachable");
    expect(await titles(store)).toEqual(["deleted long ago"]);
    expect(await waiting(store)).toEqual(["mine"]);
    expect(await engine.run()).toBe("done");
    expect(await titles(store)).toEqual(["b", "c", "mine"]);
    expect(await waiting(store)).toEqual([]);
  });

  it("makes later changes of this device come after what it received", async () => {
    const ahead = `${now + 60_000}-0003-b`;
    server.put({ ...row("a"), clocks: { title: ahead } });
    const { store, engine } = await open();
    await engine.run();
    const [added] = await store.add([task("b")]);
    expect(added?.hlc.slice(0, 18)).toBe(`${now + 60_000}-0004`);
  });

  it("is not set back by a page that arrives late", async () => {
    const { store, engine } = await open();
    const first = row("old");
    server.put(first);
    await engine.run();
    const { cursor } = (await store.read()).state;
    const save = (title: string, next: string) =>
      store.savePulled(cursor, { rows: [{ ...first, fields: { title } }], cursor: next, everything: false, shown: new Set() }, { serverTime: now, now });
    expect(await save("new", "8")).toBe(true);
    expect(await save("late", "7")).toBe(false);
    expect(await titles(store)).toEqual(["new"]);
    expect((await store.read()).state.cursor).toBe("8");
  });

  it("belongs to one user", async () => {
    const { store } = await open();
    await store.add([task("mine")]);
    const other = await DeviceStore.open("0193a000-0000-7000-8000-0000000000bb");
    expect(await other.read()).toMatchObject({ waiting: [], state: { cursor: null } });
  });
});
