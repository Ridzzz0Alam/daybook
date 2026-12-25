import { describe, expect, it } from "vitest";
import ahead from "../../../../contracts/test-vectors/hlc/ahead.json";
import hlcExample from "../../../../contracts/test-vectors/hlc/example.json";
import next from "../../../../contracts/test-vectors/hlc/next.json";
import order from "../../../../contracts/test-vectors/hlc/order.json";
import refusedClocks from "../../../../contracts/test-vectors/hlc/refused.json";
import anyOrder from "../../../../contracts/test-vectors/merge/any-order.json";
import mergeExample from "../../../../contracts/test-vectors/merge/example.json";
import fields from "../../../../contracts/test-vectors/merge/fields.json";
import notes from "../../../../contracts/test-vectors/merge/notes.json";
import refusedChanges from "../../../../contracts/test-vectors/merge/refused.json";
import { applyChanges, type Change, orders } from "@/test/merge";
import { compareHlc, limitHlc, nextHlc, parseHlc } from "./hlc";
import { type Clocks, type Entity, mergeFields, notesToKeep } from "./merge";

describe("shared cases for clocks", () => {
  it.each([...hlcExample.cases, ...order.cases])("order: $name", ({ input, expected }) => {
    expect([...input.hlcs].sort(compareHlc)).toEqual(expected.sorted);
  });

  it.each(next.cases)("next: $name", ({ input, expected }) => {
    expect(nextHlc(input.latest, input.now, input.deviceId)).toBe(expected.hlc);
  });

  it.each(refusedClocks.cases)("refused: $name", ({ input }) => {
    expect(parseHlc(input.text)).toBeNull();
  });

  it.each(ahead.cases)("ahead: $name", ({ input, expected }) => {
    expect(limitHlc(input.hlc, input.latest, input.now)).toBe(expected.hlc);
  });
});

describe("shared cases for merging", () => {
  it.each(mergeExample.cases)("example: $name", ({ input, expected }) => {
    const local = Object.entries(input.local.fields);
    const clocks = Object.fromEntries(local.map(([name, { hlc }]) => [name, hlc]));
    const merged = mergeFields(input.local.entity as Entity, clocks, input.remote);
    const values = { ...Object.fromEntries(local.map(([name, { value }]) => [name, value])), ...merged?.fields };

    expect(Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { value, hlc: merged?.clocks[name] }]))).toEqual(expected.fields);
  });

  it.each(fields.cases)("fields: $name", ({ input, expected }) => {
    expect(mergeFields(input.entity as Entity, input.clocks as Clocks, input.change)).toEqual(expected);
  });

  it.each(anyOrder.cases)("any order: $name", ({ input, expected }) => {
    for (const changes of orders<Change>(input.changes)) {
      expect(applyChanges(input.entity as Entity, [...changes, changes[0]])).toMatchObject(expected);
    }
  });

  it.each(refusedChanges.cases)("refused: $name", ({ input }) => {
    expect(mergeFields(input.entity as Entity, {}, input.change)).toBeNull();
  });

  it.each(notes.cases)("notes: $name", ({ input, expected }) => {
    expect(notesToKeep(input.current, input.change)).toBe(expected.keep);
  });
});
