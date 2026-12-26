import "fake-indexeddb/auto";
import { and, eq, notExists } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Change } from "@/app/app/sync/device-db";
import { getDb } from "@/lib/db/client";
import { tasks } from "@/modules/tasks/db/schema";
import { db, deleteUsers, newUser } from "@/modules/tasks/service/test-data";
import { checkLatest, checkValues, checkWhole } from "@/test/sync-checks";
import { randomOf, SimulatedDevice } from "@/test/simulated-device";
import { type Copy, copyOf } from "@/test/sync-device";
import { syncChanges } from "../db/schema";
import type { PushResult } from "./push";

/*
 * Devices with the code of the browser that work at the same time, over a network that loses requests and answers, repeats them and is late. At the end all must hold the
 * same, and nothing may be lost. A failure prints its seed. `SYNC_SEEDS=7,8` runs these seeds instead of the usual ones.
 */

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
vi.mocked(getDb).mockReturnValue(db);

afterAll(deleteUsers);

const SEEDS = process.env.SYNC_SEEDS?.split(",").map(Number) ?? [1, 2, 3, 4, 5, 6];
const STEPS = 120;

/** As text and back, because that is how it came to the devices. */
const sorted = (copy: Copy) => (JSON.parse(JSON.stringify([...copy])) as [string, unknown][]).sort(([left], [right]) => (left < right ? -1 : 1));

describe("devices that change things at the same time", () => {
  it.each(SEEDS)("all hold the same in the end (seed %i)", async (seed) => {
    const random = randomOf(seed);
    const userId = await newUser();
    const made = new Map<string, Change>();
    const answers = new Map<string, PushResult>();
    const skews = [0, -7 * 60_000, 24 * 3_600_000];
    const devices = skews.map((skew) => new SimulatedDevice(userId, skew, made, answers));
    const gone = new Set<string>();
    /** Tasks that were there once, also if only for a moment, and are not any more. */
    const findMissing = async () => {
      const row = db.select().from(tasks).where(eq(tasks.id, syncChanges.id));
      const own = and(eq(syncChanges.userId, userId), eq(syncChanges.entity, "task"));
      return new Set((await db.select({ id: syncChanges.id }).from(syncChanges).where(and(own, notExists(row)))).map(({ id }) => id));
    };
    /** Completed copies, and the repeating task of each. Then the copies of subtasks, and the task that each is in. */
    const copies = new Map<string, unknown>();
    const copiedSubtasks = new Map<string, unknown>();

    for (const device of devices) {
      await device.restart();
      await device.sync();
      device.network = random;
    }
    for (let step = 0; step < STEPS; step++) {
      const device = random.pick(devices);
      if (!device) continue;
      for (const [key, { fields }] of device.copy) {
        if (fields.repeatOf) (fields.parentId ? copiedSubtasks : copies).set(key.slice("task ".length), fields.parentId ?? fields.repeatOf);
      }
      for (let count = random.below(4); count > 0; count--) await device.act(random);
      if (random.chance(0.4)) await device.sync();
      if (random.chance(0.1)) await device.restart();
      if (random.chance(0.15)) await device.deliverLate(random);
      // Two at the same moment.
      if (random.chance(0.15)) {
        const before = await findMissing();
        const [deleted] = await Promise.all([device.deleteForGood(random), ...devices.map((each) => each.sync())]);
        for (const id of await findMissing()) if (!before.has(id)) gone.add(id);
        if (deleted) for (const each of devices) await each.changeLate(random, deleted);
      }
    }
    for (const device of devices) await device.finish();
    for (const device of devices) await device.sync();

    const fresh = await copyOf(userId);
    for (const device of devices) expect(sorted(device.copy)).toEqual(sorted(fresh));
    for (const device of devices) {
      expect(await device.waiting()).toBe(0);
      for (const id of device.added) expect(answers.has(id)).toBe(true);
    }
    // "Undo" takes a copy back, with the subtasks that are in it then.
    const changes = [...made.values()];
    const undone = new Set(changes.flatMap((change) => ("action" in change && change.action === "undo" && answers.get(change.id)?.status === "done" ? [change.input.id] : [])));
    const isMissing = (id: string) => !fresh.has(`task ${id}`);
    for (const [id, source] of copies) if (undone.has(source) && isMissing(id)) gone.add(id);
    for (const [id, parent] of copiedSubtasks) if (gone.has(String(parent)) && isMissing(id)) gone.add(id);
    for (const change of changes) if ("entity" in change && gone.has(String(change.fields.parentId)) && isMissing(change.entityId)) gone.add(change.entityId);
    checkWhole(fresh);
    expect(checkValues(fresh, changes)).toBeGreaterThan(10);
    checkLatest(fresh, changes, answers, gone);
    // Most of what the devices did must have been possible, or this checks nothing.
    const done = [...answers.values()].filter((answer) => answer.status !== "rejected").length;
    expect(done / answers.size).toBeGreaterThan(0.5);
  });
});
