import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyChanges } from "@/test/merge";
import { compareHlc, limitHlc, MOST_AHEAD_MS, nextHlc, parseHlc, writeHlc } from "./hlc";
import { FIELD_GROUPS, mergeFields } from "./merge";

const NOW = 1_803_902_400_000;
const DEVICES = ["device-a", "device-b", "device-c"];
const clocks = fc.record({
  millis: fc.integer({ min: NOW, max: NOW + 3 }),
  counter: fc.integer({ min: 0, max: 2 }),
  deviceId: fc.constantFrom(...DEVICES),
});

describe("clocks", () => {
  it("are the same after writing and reading them", () => {
    fc.assert(
      fc.property(clocks, (parts) => {
        expect(parseHlc(writeHlc(parts))).toEqual(parts);
      }),
    );
  });

  it("go up on every device, whatever its time does and whatever it receives", () => {
    const steps = fc.array(fc.record({ now: fc.integer({ min: 0, max: NOW * 2 }), received: fc.option(clocks) }), { minLength: 1, maxLength: 20 });

    fc.assert(
      fc.property(steps, (all) => {
        let latest: string | null = null;
        for (const { now, received } of all) {
          const other = received && writeHlc(received);
          if (other && (latest === null || compareHlc(other, latest) > 0)) latest = other;
          const made: string = nextHlc(latest, now, "device-a");
          if (latest !== null) expect(compareHlc(made, latest)).toBeGreaterThan(0);
          latest = made;
        }
      }),
    );
  });

  it("of a device that is far ahead keep their order, and are never ahead of the server for more than the limit", () => {
    let own: string | null = null;
    let counted: string | null = null;
    for (let change = 0; change < 5; change += 1) {
      own = nextHlc(own, NOW + 24 * 60 * 60 * 1000 + change, "device-a");
      const limited = limitHlc(own, counted, NOW);
      if (counted !== null) expect(compareHlc(limited, counted)).toBeGreaterThan(0);
      expect(parseHlc(limited)?.millis).toBeLessThanOrEqual(NOW + MOST_AHEAD_MS);
      counted = limited;
    }
  });

  it("cannot be written with parts that do not fit", () => {
    expect(() => writeHlc({ millis: NOW, counter: 10_000, deviceId: "a" })).toThrow();
    expect(() => writeHlc({ millis: NOW, counter: 0, deviceId: "" })).toThrow();
    expect(() => limitHlc("yesterday", null, NOW)).toThrow();
  });
});

describe("merging", () => {
  it("gives the same for any order of the same changes, with any of them repeated", () => {
    const groups = Object.values<readonly string[]>(FIELD_GROUPS.task);
    const fields = fc.oneof(
      fc.record({ names: fc.constantFrom(...groups), value: fc.integer() }).map(({ names, value }) => Object.fromEntries(names.map((name) => [name, value]))),
      fc.dictionary(fc.constantFrom("tag-1", "tag-2"), fc.boolean(), { minKeys: 1 }).map((tags) => ({ tags: { ...tags } })),
    );
    const changes = fc.uniqueArray(fc.record({ hlc: clocks.map(writeHlc), fields }), { selector: ({ hlc }) => hlc, minLength: 1, maxLength: 8 });
    const both = changes.chain((all) =>
      fc.tuple(fc.constant(all), fc.shuffledSubarray([...all, ...all], { minLength: all.length * 2, maxLength: all.length * 2 })),
    );

    fc.assert(
      fc.property(both, ([all, shuffled]) => {
        expect(applyChanges("task", shuffled)).toEqual(applyChanges("task", all));
      }),
    );
  });

  it("does not take names from the prototype of an object for fields", () => {
    const hlc = nextHlc(null, NOW, "device-a");
    expect(mergeFields("task", {}, { hlc, fields: JSON.parse('{"__proto__": 1}') })).toBeNull();
    expect(mergeFields("task", {}, { hlc, fields: { constructor: 1 } })).toBeNull();
  });
});
