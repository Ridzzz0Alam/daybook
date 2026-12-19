import { describe, expect, it } from "vitest";
import { createUuidV7Generator, uuidv7 } from "./uuidv7";

const UUID_V7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type Decoded = {
  bytes: Uint8Array;
  timestamp: number;
  counter: number;
  variant: number;
};

function decode(uuid: string): Decoded {
  const hex = uuid.replaceAll("-", "");
  const bytes = Uint8Array.from({ length: 16 }, (_, index) => Number.parseInt(hex.slice(index * 2, index * 2 + 2), 16));
  const timestamp = Array.from(bytes.slice(0, 6)).reduce((value, byte) => value * 256 + byte, 0);
  return {
    bytes,
    timestamp,
    counter: ((bytes[6] & 0x0f) << 8) | bytes[7],
    variant: bytes[8] >> 6,
  };
}

function compareBytes(left: Uint8Array, right: Uint8Array): number {
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index];
  }
  return 0;
}

function fixedRandomBytes(fill: number): (size: number) => Uint8Array {
  return (size) => new Uint8Array(size).fill(fill);
}

function sequenceRandomBytes(): (size: number) => Uint8Array {
  let state = 0x12345678;
  return (size) => {
    const bytes = new Uint8Array(size);
    for (let index = 0; index < size; index += 1) {
      state = (state * 1664525 + 1013904223) >>> 0;
      bytes[index] = state >>> 24;
    }
    return bytes;
  };
}

describe("uuidv7", () => {
  it("is lowercase hex with hyphens, version 7 and the RFC 9562 variant", () => {
    const uuid = createUuidV7Generator({
      now: () => 1_700_000_000_123,
      randomBytes: fixedRandomBytes(0xab),
    })();

    expect(uuid).toMatch(UUID_V7_PATTERN);
    expect(uuid).toBe(uuid.toLowerCase());

    const decoded = decode(uuid);
    expect(decoded.variant).toBe(0b10);
  });

  it("embeds the Unix millisecond timestamp in the first 48 bits", () => {
    const timestamp = 1_700_000_000_123;
    const uuid = createUuidV7Generator({ now: () => timestamp, randomBytes: fixedRandomBytes(0x12) })();

    expect(decode(uuid).timestamp).toBe(timestamp);
  });

  it("seeds the counter in rand_a with its top bit clear", () => {
    const uuid = createUuidV7Generator({ now: () => 1000, randomBytes: fixedRandomBytes(0xff) })();

    const { counter } = decode(uuid);
    expect(counter).toBe(0x7ff);
    expect(counter & 0x800).toBe(0);
  });

  it("uses random bytes for the 62 rand_b bits", () => {
    const uuid = createUuidV7Generator({ now: () => 1000, randomBytes: fixedRandomBytes(0xff) })();
    const decoded = decode(uuid);

    expect(Array.from(decoded.bytes.slice(8))).toEqual([0xbf, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
  });

  it("increments the counter for ids created in the same millisecond", () => {
    const next = createUuidV7Generator({
      now: () => 1000,
      randomBytes: (size) => new Uint8Array(size).fill(size === 2 ? 0x05 : 0x00),
    });

    const first = decode(next());
    const second = decode(next());
    const third = decode(next());

    expect([first.counter, second.counter, third.counter]).toEqual([0x505, 0x506, 0x507]);
    expect([first.timestamp, second.timestamp, third.timestamp]).toEqual([1000, 1000, 1000]);
  });

  it("generates 10,000 ids in one millisecond strictly increasing", () => {
    const next = createUuidV7Generator({ now: () => 1_700_000_000_000, randomBytes: sequenceRandomBytes() });
    const ids = Array.from({ length: 10_000 }, () => next());

    for (let index = 1; index < ids.length; index += 1) {
      expect(ids[index] > ids[index - 1]).toBe(true);
    }
    for (let index = 1; index < ids.length; index += 1) {
      expect(decode(ids[index]).timestamp >= decode(ids[index - 1]).timestamp).toBe(true);
    }
  });

  it("moves the timestamp on by 1 ms and reseeds the counter when it overflows", () => {
    const timestamp = 1_700_000_000_000;
    // 0x7ff is the largest seed (top bit clear), so 2,048 increments reach 0xfff and the next id overflows.
    const seeds = [0x7ff, 0x005];
    let seedIndex = 0;
    const next = createUuidV7Generator({
      now: () => timestamp,
      randomBytes: (size) => {
        if (size === 2) {
          const seed = seeds[Math.min(seedIndex, seeds.length - 1)];
          seedIndex += 1;
          return new Uint8Array([(seed >> 8) & 0xff, seed & 0xff]);
        }
        return new Uint8Array(size).fill(0x22);
      },
    });

    const ids = Array.from({ length: 2050 }, () => next());
    const beforeOverflow = decode(ids[2048]);
    const afterOverflow = decode(ids[2049]);

    expect(beforeOverflow.timestamp).toBe(timestamp);
    expect(beforeOverflow.counter).toBe(0xfff);
    expect(afterOverflow.timestamp).toBe(timestamp + 1);
    expect(afterOverflow.counter).toBe(0x005);
    expect(ids[2049] > ids[2048]).toBe(true);
  });

  it("keeps the stored timestamp and stays increasing when the clock goes backwards", () => {
    const timestamp = 1_700_000_000_000;
    const times = [timestamp, timestamp, timestamp - 500, timestamp - 200, timestamp - 1, timestamp];
    let timeIndex = 0;
    const next = createUuidV7Generator({
      now: () => times[timeIndex++],
      randomBytes: fixedRandomBytes(0x00),
    });

    const decoded = times.map(() => decode(next()));

    expect(decoded.map((value) => value.timestamp)).toEqual(times.map(() => timestamp));
    expect(decoded.map((value) => value.counter)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("uses a new timestamp and seed once the clock moves past the stored one", () => {
    const timestamp = 1_700_000_000_000;
    let current = timestamp;
    let seed = 0x101;
    const next = createUuidV7Generator({
      now: () => current,
      randomBytes: (size) => {
        if (size !== 2) return new Uint8Array(size);
        const value = seed;
        seed += 0x100;
        return new Uint8Array([(value >> 8) & 0xff, value & 0xff]);
      },
    });

    const first = decode(next());
    current = timestamp + 5;
    const second = decode(next());

    expect(first.timestamp).toBe(timestamp);
    expect(first.counter).toBe(0x101);
    expect(second.timestamp).toBe(timestamp + 5);
    expect(second.counter).toBe(0x201);
  });

  it("sorts the same as text and as bytes", () => {
    const timestamp = 1_700_000_000_000;
    let current = timestamp;
    let step = 0;
    const next = createUuidV7Generator({
      now: () => {
        step += 1;
        current += step % 3 === 0 ? -1 : step % 3;
        return current;
      },
      randomBytes: sequenceRandomBytes(),
    });
    const ids = Array.from({ length: 200 }, () => next());

    const byText = [...ids].sort();
    const byBytes = [...ids].sort((left, right) => compareBytes(decode(left).bytes, decode(right).bytes));

    expect(new Set(ids).size).toBe(ids.length);
    expect(byText).toEqual(byBytes);
  });

  it("defaults to the platform clock and Web Crypto", () => {
    const first = uuidv7();
    const second = uuidv7();

    expect(first).toMatch(UUID_V7_PATTERN);
    expect(second).toMatch(UUID_V7_PATTERN);
    expect(second > first).toBe(true);
  });
});
