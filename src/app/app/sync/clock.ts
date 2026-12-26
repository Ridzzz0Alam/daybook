import { type Hlc, laterHlc, MOST_AHEAD_MS, nextHlc, parseHlc } from "@/modules/sync/domain/hlc";
import type { Change, DeviceState, Row } from "./device-db";

/** A clock that is wrong by less than this is left alone. */
const TOLERATED_MS = 60_000;

/** The state after making a clock for a new change. `now` is what the device thinks. */
export function tick(state: DeviceState, now: number): DeviceState & { latestHlc: Hlc } {
  return { ...state, latestHlc: nextHlc(state.latestHlc, now + state.offset, state.deviceId) };
}

/** Every new change has to come after what the user can see. */
export const latestOf = (rows: Iterable<Row>, latest: Hlc | null): Hlc | null => {
  let found = latest;
  for (const row of rows) for (const hlc of Object.values(row.clocks)) found = laterHlc(found, hlc);
  return found;
};

/** Compares the time of the device with that of the server, for new changes and for the latest clock. */
export function correct(state: DeviceState, serverTime: number, now: number): DeviceState {
  const difference = serverTime - now;
  const latest = state.latestHlc === null ? null : parseHlc(state.latestHlc);
  return {
    ...state,
    offset: Math.abs(difference) > TOLERATED_MS ? difference : 0,
    isClockWrong: latest !== null && latest.millis > serverTime + MOST_AHEAD_MS,
  };
}

/**
 * Forgets a clock that was made with a wrong time, and gives the changes that wait new ones in their order. Only after a pull: the server
 * may have counted earlier changes of this device with a clock that is ahead of its own time, and the new ones have to be later than that.
 * Notes that were based on one of the changes stay based on it.
 */
export function renewClocks(state: DeviceState, changes: Change[], now: number): { state: DeviceState; changes: Change[] } {
  const renewed = new Map<string, string>();
  let current: DeviceState = { ...state, latestHlc: state.latestReceived, isClockWrong: false };
  const result = changes.map((change) => {
    const next = tick(current, now);
    current = next;
    renewed.set(change.hlc, next.latestHlc);
    if (!("entity" in change) || change.basedOn === null) return { ...change, hlc: next.latestHlc };
    return { ...change, hlc: next.latestHlc, basedOn: renewed.get(change.basedOn) ?? change.basedOn };
  });
  return { state: current, changes: result };
}
