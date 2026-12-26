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

/**
 * Compares the time of the device with that of the server. `isWrong`: the latest clock was made with a wrong time and is forgotten, so the
 * changes that still wait need new ones (`renewClocks`).
 */
export function correct(state: DeviceState, serverTime: number, now: number): { state: DeviceState; isWrong: boolean } {
  const difference = serverTime - now;
  const offset = Math.abs(difference) > TOLERATED_MS ? difference : 0;
  const latest = state.latestHlc === null ? null : parseHlc(state.latestHlc);
  const isWrong = latest !== null && latest.millis > serverTime + MOST_AHEAD_MS;
  return { state: { ...state, offset, latestHlc: isWrong ? null : state.latestHlc }, isWrong };
}

/** New clocks for changes that wait, in their order. Notes that were based on one of them stay based on it. */
export function renewClocks(state: DeviceState, changes: Change[], now: number): { state: DeviceState; changes: Change[] } {
  const renewed = new Map<string, string>();
  let current = state;
  const result = changes.map((change) => {
    const next = tick(current, now);
    current = next;
    renewed.set(change.hlc, next.latestHlc);
    if (!("entity" in change) || change.basedOn === null) return { ...change, hlc: next.latestHlc };
    return { ...change, hlc: next.latestHlc, basedOn: renewed.get(change.basedOn) ?? change.basedOn };
  });
  return { state: current, changes: result };
}
