import "fake-indexeddb/auto";
import { afterAll, expect, it, vi } from "vitest";
import { DeviceStore } from "@/app/app/sync/device-store";
import { SyncEngine } from "@/app/app/sync/engine";
import type { SyncServer } from "@/app/app/sync/server";
import { getDb } from "@/lib/db/client";
import { uuidv7 } from "@/lib/ids/uuidv7";
import { db, deleteUsers, newUser } from "@/modules/tasks/service/test-data";
import { copyOf, deviceOf, fieldsOf, place, START } from "@/test/sync-device";
import { pullChanges } from "./pull";
import { pushChanges } from "./push";

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
vi.mocked(getDb).mockReturnValue(db);

afterAll(deleteUsers);

it("a device whose clock is a day ahead keeps the order of its changes, also after another one that is a little ahead", async () => {
  const userId = await newUser();
  const other = deviceOf(userId, "b");
  const inbox = [...(await copyOf(userId)).keys()].find((key) => key.startsWith("list "))?.slice(5) ?? "";
  const id = uuidv7();
  const twoAhead = Math.floor((Date.now() - START) / 60_000) + 2;
  const others = [other.set(0, "task", id, { title: "New", ...place(inbox) }), other.set(twoAhead, "task", id, { title: "Other" })];
  expect(await other.push(...others)).toEqual(["done", "done"]);

  const now = () => Date.now() + 24 * 3_600_000;
  const store = await DeviceStore.open(userId, { now });
  const server: SyncServer = {
    push: async (batch) => {
      const answer = await pushChanges(userId, { userId, ...batch });
      return answer.ok ? answer : { ok: false, error: "unreachable" };
    },
    pull: async (since) => {
      const answer = await pullChanges(userId, { since, forUser: userId });
      return answer.ok ? answer : { ok: false, error: "unreachable" };
    },
  };
  // One change in each request, so that the device learns of its clock between them.
  const engine = new SyncEngine(store, server, { now, changed: () => {}, mostChanges: 1 });
  const title = (text: string) => ({ entity: "task" as const, entityId: id, fields: { title: text }, basedOn: null });
  await store.add([title("First"), title("Second"), title("Third")]);
  expect(await engine.run()).toBe("done");
  expect((await fieldsOf(userId, "task", id))?.title).toBe("Third");
  await store.add([title("Fourth")]);
  await engine.run();
  expect((await fieldsOf(userId, "task", id))?.title).toBe("Fourth");
});
