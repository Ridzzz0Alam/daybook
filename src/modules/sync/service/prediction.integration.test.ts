import "fake-indexeddb/auto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { isGuess } from "@/app/app/sync/predict/occurrences";
import { getDb } from "@/lib/db/client";
import { db, deleteUsers, newUser } from "@/modules/tasks/service/test-data";
import { randomOf, SimulatedDevice } from "@/test/simulated-device";
import type { Copy } from "@/test/sync-device";
import type { PushResult } from "./push";

/*
 * One device alone: what it shows while changes wait must be what the server makes of them. Random changes, a few at a time, against the real
 * server. A failure prints its seed. `SYNC_SEEDS=7,8` runs these seeds instead of the usual ones.
 */

vi.mock("@/lib/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/db/client")>()),
  getDb: vi.fn(),
}));
vi.mocked(getDb).mockReturnValue(db);

afterAll(deleteUsers);

const SEEDS = process.env.SYNC_SEEDS?.split(",").map(Number) ?? [1, 2, 3, 4, 5, 6];
const STEPS = 60;

/**
 * Only the server knows the ids of some copies. Those are compared by all that they have, with the tasks that they belong to in place of the ids. `known`: the ids that
 * both sides have.
 */
function comparable(copy: Copy, known: ReadonlySet<string>) {
  const describe = (key: string): unknown => {
    const row = copy.get(key);
    const { parentId, repeatOf } = row?.fields ?? {};
    const named = (id: unknown) => (typeof id === "string" && copy.has(`task ${id}`) && !known.has(`task ${id}`) ? describe(`task ${id}`) : id);
    return { ...row, fields: { ...row?.fields, parentId: named(parentId), repeatOf: named(repeatOf) } };
  };
  const isKnown = (key: string) => known.has(key);
  const text = (key: string) => JSON.stringify(describe(key), (_, value: unknown) =>
    typeof value === "object" && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1))) : value);
  return {
    known: Object.fromEntries([...copy.keys()].filter(isKnown).sort().map((key) => [key, describe(key)])),
    unknown: [...copy.keys()].filter((key) => !isKnown(key)).map(text).sort(),
  };
}

describe("what a device shows before the server has its changes", () => {
  let copies = 0;

  it.each(SEEDS)("is what the server makes of them (seed %i)", async (seed) => {
    const random = randomOf(seed);
    const made = new Map();
    const answers = new Map<string, PushResult>();
    const device = new SimulatedDevice(await newUser(), 0, made, answers);
    await device.restart();
    await device.sync();
    for (let step = 0; step < STEPS; step++) {
      for (let count = 1 + random.below(5); count > 0; count--) await device.act(random);
      const shown = device.shown;
      const ids = [...answers.keys()];
      await device.sync();
      expect(await device.waiting()).toBe(0);
      const known = new Set([...shown.keys()].filter((key) => !isGuess(key.slice("task ".length))));
      copies += shown.size - known.size;
      const changes = [...answers].filter(([id]) => !ids.includes(id)).map(([id, answer]) => ({ ...made.get(id), answer }));
      expect(comparable(shown, known), `step ${step}: ${JSON.stringify(changes, null, 1)}`).toEqual(comparable(device.copy, known));
      if (random.chance(0.1)) {
        await device.deleteForGood(random);
        await device.sync();
      }
      if (random.chance(0.1)) await device.restart();
    }
    const done = [...answers.values()].filter((answer) => answer.status !== "rejected").length;
    expect(done / answers.size).toBeGreaterThan(0.5);
  });

  it.skipIf(process.env.SYNC_SEEDS)("was also checked for completed occurrences", () => {
    expect(copies).toBeGreaterThan(10);
  });
});
