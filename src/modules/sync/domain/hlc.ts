/**
 * A hybrid logical clock (ADR 0003): when a change was made, as text that sorts in the right order. It has the device's time in
 * milliseconds, a counter for changes in the same millisecond, and the device, so that two clocks are never equal.
 * `1734469200000-0003-01939f5e-8c00-7000-8000-000000000001`
 */
export type Hlc = string;

export type HlcParts = { millis: number; counter: number; deviceId: string };

/** A clock may be this much ahead of the server. */
export const MOST_AHEAD_MS = 5 * 60 * 1000;

const PATTERN = /^(\d{13})-(\d{4})-([0-9a-z][0-9a-z-]{0,35})$/;
const MAX_MILLIS = 9_999_999_999_999;
const MAX_COUNTER = 9_999;

export function parseHlc(text: string): HlcParts | null {
  const match = PATTERN.exec(text);
  return match && match[0] === text ? { millis: Number(match[1]), counter: Number(match[2]), deviceId: match[3] } : null;
}

export function writeHlc({ millis, counter, deviceId }: HlcParts): Hlc {
  const text = `${String(millis).padStart(13, "0")}-${String(counter).padStart(4, "0")}-${deviceId}`;
  if (!parseHlc(text)) throw new Error(`Not a clock: ${text}`);
  return text;
}

/** Below 0 if `left` is earlier. Every part before the device has a fixed length, so comparing the text is enough. */
export function compareHlc(left: Hlc, right: Hlc): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** The later one. `null` is before everything: a field that no device has changed yet. */
export function laterHlc(left: Hlc | null, right: Hlc | null): Hlc | null {
  if (left === null || right === null) return left ?? right;
  return compareHlc(left, right) < 0 ? right : left;
}

/**
 * The clock for a new change. `latest` is the latest one that this device has made or received, so the new one is after everything
 * that the user can have seen, also when the device's time is behind.
 */
export function nextHlc(latest: Hlc | null, now: number, deviceId: string): Hlc {
  const time = Math.min(Math.max(Math.trunc(now), 0), MAX_MILLIS);
  const last = latest === null ? null : parseHlc(latest);
  if (!last || time > last.millis) return writeHlc({ millis: time, counter: 0, deviceId });
  if (last.counter < MAX_COUNTER) return writeHlc({ millis: last.millis, counter: last.counter + 1, deviceId });
  return writeHlc({ millis: last.millis + 1, counter: 0, deviceId });
}

/**
 * For the server: the clock that counts for a change. One that is too far ahead would win against everything that others do until then,
 * so it gets the next one after `latest`: the latest that counted for any change of this user. So it still comes after everything
 * that the device can have seen, and the device's changes keep their order.
 */
export function limitHlc(hlc: Hlc, latest: Hlc | null, now: number): Hlc {
  const parts = parseHlc(hlc);
  if (!parts) throw new Error(`Not a clock: ${hlc}`);
  return parts.millis > now + MOST_AHEAD_MS ? nextHlc(latest, now, parts.deviceId) : hlc;
}
