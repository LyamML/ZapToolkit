import type { RandomSource } from '../random/RandomSource';
import { randomBytes } from './RandomBits';
import { TimeOrderedClock } from './TimeOrderedClock';

/** How a UUID is written. The standard form is lowercase, with hyphens, no braces. */
export interface UuidFormat {
  readonly uppercase: boolean;
  readonly hyphens: boolean;
  /** `{…}`, as Windows and .NET write a GUID. */
  readonly braces: boolean;
}

export const STANDARD_UUID_FORMAT: UuidFormat = { uppercase: false, hyphens: true, braces: false };

/** Random bits of a version 4 UUID: 128 minus 4 for the version and 2 for the variant. */
export const UUID_V4_RANDOM_BITS = 122;

/** Random bits of a version 7 UUID: 12 in `rand_a`, 62 in `rand_b` (RFC 9562 § 5.7). */
export const UUID_V7_RANDOM_BITS = 74;

/** The 16 bytes of a UUID, written as asked. */
export function formatUuid(bytes: Uint8Array, format: UuidFormat = STANDARD_UUID_FORMAT): string {
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const grouped = format.hyphens
    ? `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
    : hex;
  const cased = format.uppercase ? grouped.toUpperCase() : grouped;
  return format.braces ? `{${cased}}` : cased;
}

/** Version 4: random, but for the version (4) and the variant (10) bits (RFC 9562 § 5.4). */
export class UuidV4Generator {
  readonly #source: RandomSource;

  constructor(source: RandomSource) {
    this.#source = source;
  }

  next(): Uint8Array {
    const bytes = randomBytes(this.#source, 16);
    bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
    bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
    return bytes;
  }
}

/**
 * Version 7: the time in milliseconds on 48 bits, then 74 random bits (RFC 9562 § 5.7).
 * IDs made one after the other always sort in that order, even within a millisecond.
 */
export class UuidV7Generator {
  readonly #clock: TimeOrderedClock;

  constructor(source: RandomSource) {
    this.#clock = new TimeOrderedClock(source, UUID_V7_RANDOM_BITS);
  }

  next(now: number): Uint8Array {
    const { time, random } = this.#clock.next(now);
    const bytes = new Uint8Array(16);
    let rest = BigInt(time);
    for (let i = 5; i >= 0; i--) {
      bytes[i] = Number(rest & 0xffn);
      rest >>= 8n;
    }
    const randA = Number(random >> 62n); // 12 bits
    let randB = random & ((1n << 62n) - 1n);
    bytes[6] = 0x70 | (randA >> 8);
    bytes[7] = randA & 0xff;
    for (let i = 15; i >= 9; i--) {
      bytes[i] = Number(randB & 0xffn);
      randB >>= 8n;
    }
    bytes[8] = 0x80 | Number(randB & 0x3fn);
    return bytes;
  }
}

/** The time written in a version 7 UUID, in milliseconds; `undefined` for any other text. */
export function timeOfUuidV7(text: string): number | undefined {
  const hex = text
    .trim()
    .replace(/^\{(.*)\}$/, '$1')
    .replaceAll('-', '');
  if (!/^[0-9a-f]{32}$/i.test(hex) || hex[12] !== '7' || !/[89ab]/i.test(hex[16] ?? '')) {
    return undefined;
  }
  return Number.parseInt(hex.slice(0, 12), 16);
}
