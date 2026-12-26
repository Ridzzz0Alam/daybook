import { describe, expect, it } from "vitest";
import { parseHlc } from "@/modules/sync/domain/hlc";
import { correct, latestOf, renewClocks, tick } from "./clock";
import type { Change, DeviceState } from "./device-db";

const NOW = 1_800_000_000_000;
const DAY = 86_400_000;
const start: DeviceState = { deviceId: "a", cursor: null, latestHlc: null, offset: 0, syncedAt: null, revisions: [] };
const millis = (state: DeviceState) => parseHlc(state.latestHlc ?? "")?.millis;

describe("the clock of a device", () => {
  it("is left alone if it is off by less than a minute", () => {
    expect(correct(start, NOW + 59_000, NOW).state.offset).toBe(0);
  });

  it("is corrected for new changes if it is wrong", () => {
    const { state } = correct(start, NOW, NOW - DAY);
    expect(millis(tick(state, NOW - DAY + 5))).toBe(NOW + 5);
  });

  it("is not corrected any more once it is right", () => {
    const { state } = correct({ ...start, offset: DAY }, NOW, NOW);
    expect(state.offset).toBe(0);
  });

  it("forgets the latest clock only if that is more than five minutes ahead", () => {
    const minutesAhead = (minutes: number) => tick(start, NOW + minutes * 60_000);
    expect(correct(minutesAhead(4), NOW, NOW)).toMatchObject({ isWrong: false, state: { latestHlc: minutesAhead(4).latestHlc } });
    expect(correct(minutesAhead(6), NOW, NOW)).toMatchObject({ isWrong: true, state: { latestHlc: null } });
  });

  it("gives waiting changes new clocks in their order, and keeps what notes were based on", () => {
    const ahead = tick(start, NOW + DAY);
    const notes = (id: string, hlc: string, basedOn: string | null): Change => ({ id, hlc, entity: "task", entityId: "t", fields: { notes: id }, basedOn });
    const second = tick(ahead, NOW + DAY);
    const old = [notes("1", ahead.latestHlc, "1700000000000-0000-b"), notes("2", second.latestHlc, ahead.latestHlc)];
    const { state, changes } = renewClocks({ ...start, offset: -DAY }, old, NOW + DAY);
    expect(changes.map((change) => parseHlc(change.hlc))).toEqual([
      { millis: NOW, counter: 0, deviceId: "a" },
      { millis: NOW, counter: 1, deviceId: "a" },
    ]);
    expect(changes).toMatchObject([{ basedOn: "1700000000000-0000-b" }, { basedOn: changes[0]?.hlc }]);
    expect(state.latestHlc).toBe(changes[1]?.hlc);
  });

  it("comes after every clock that was received", () => {
    const row = { entity: "task" as const, id: "t", fields: {}, clocks: { title: "1800000000500-0007-b", notes: "1800000000100-0000-b" } };
    const latestHlc = latestOf([row], null);
    expect(tick({ ...start, latestHlc }, NOW).latestHlc).toBe("1800000000500-0008-a");
  });
});
