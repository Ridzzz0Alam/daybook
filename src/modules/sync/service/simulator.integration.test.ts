import "fake-indexeddb/auto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { Change } from "@/app/app/sync/device-db";
import { getDb } from "@/lib/db/client";
import { tasks } from "@/modules/tasks/db/schema";
import { db, deleteUsers, newUser } from "@/modules/tasks/service/test-data";
import { checkLatest, checkValues, checkWhole } from "@/test/sync-checks";
import { randomOf, SimulatedDevice } from "@/test/simulated-device";
import { type Copy, copyOf } from "@/test/sync-device";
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
    let there = new Set<string>();
    const noteGone = async () => {
      const now = new Set((await db.select({ id: tasks.id }).from(tasks).where(eq(tasks.userId, userId))).map((row) => row.id));
      for (const id of there) if (!now.has(id)) gone.add(id);
      there = now;
    };

    for (const device of devices) {
      await device.restart();
      await device.sync();
      device.network = random;
    }
    for (let step = 0; step < STEPS; step++) {
      const device = random.pick(devices);
      if (!device) continue;
      for (let count = random.below(4); count > 0; count--) await device.act(random);
      if (random.chance(0.4)) await device.sync();
      if (random.chance(0.1)) await device.restart();
      if (random.chance(0.15)) await device.deliverLate(random);
      // Two at the same moment.
      if (random.chance(0.15)) {
        await noteGone();
        const [deleted] = await Promise.all([device.deleteForGood(random), ...devices.map((each) => each.sync())]);
        await noteGone();
        if (deleted) for (const each of devices) await each.changeLate(random, deleted);
      }
    }
    for (const device of devices) await device.finish();
    for (const device of devices) await device.sync();

    const fresh = await copyOf(userId);
    for (const device of devices) {
      expect(sorted(device.copy)).toEqual(sorted(fresh));
      expect(device.shown).toEqual(device.copy);
    }
    for (const device of devices) {
      expect(await device.waiting()).toBe(0);
      for (const id of device.added) expect(answers.has(id)).toBe(true);
    }
    checkWhole(fresh);
    expect(checkValues(fresh, [...made.values()])).toBeGreaterThan(10);
    checkLatest(fresh, [...made.values()], answers, gone);
    // Most of what the devices did must have been possible, or this checks nothing.
    const done = [...answers.values()].filter((answer) => answer.status !== "rejected").length;
    expect(done / answers.size).toBeGreaterThan(0.5);
  });
});
