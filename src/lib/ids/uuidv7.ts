export interface UuidV7GeneratorOptions {
  now?: () => number;
  randomBytes?: (size: number) => Uint8Array;
}

const MAX_COUNTER = 0xfff;
const COUNTER_SEED_MASK = 0x7ff;

function webCryptoRandomBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * Builds a UUIDv7 (RFC 9562) generator. Ids are strictly increasing: ids made in the same millisecond
 * increment a 12-bit counter (seeded with its top bit clear for a new millisecond), a counter overflow moves
 * the stored timestamp on by 1 ms and reseeds it, and a clock that goes backwards keeps the stored timestamp.
 */
export function createUuidV7Generator(options: UuidV7GeneratorOptions = {}): () => string {
  const now = options.now ?? Date.now;
  const randomBytes = options.randomBytes ?? webCryptoRandomBytes;
  let lastTimestamp: number | undefined;
  let counter = 0;

  function seedCounter(): number {
    const bytes = randomBytes(2);
    return ((bytes[0] << 8) | bytes[1]) & COUNTER_SEED_MASK;
  }

  return function nextUuidV7(): string {
    const current = Math.floor(now());
    if (lastTimestamp === undefined || current > lastTimestamp) {
      lastTimestamp = current;
      counter = seedCounter();
    } else {
      counter += 1;
      if (counter > MAX_COUNTER) {
        lastTimestamp += 1;
        counter = seedCounter();
      }
    }

    const timestamp = lastTimestamp;
    const random = randomBytes(8);
    const bytes = new Uint8Array(16);

    bytes[0] = Math.floor(timestamp / 2 ** 40) & 0xff;
    bytes[1] = Math.floor(timestamp / 2 ** 32) & 0xff;
    bytes[2] = Math.floor(timestamp / 2 ** 24) & 0xff;
    bytes[3] = Math.floor(timestamp / 2 ** 16) & 0xff;
    bytes[4] = Math.floor(timestamp / 2 ** 8) & 0xff;
    bytes[5] = timestamp & 0xff;
    bytes[6] = 0x70 | ((counter >> 8) & 0x0f);
    bytes[7] = counter & 0xff;
    bytes[8] = 0x80 | (random[0] & 0x3f);
    bytes.set(random.subarray(1, 8), 9);

    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
}

const defaultGenerator = createUuidV7Generator();

export function uuidv7(): string {
  return defaultGenerator();
}
