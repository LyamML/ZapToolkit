import type { RandomSource } from '../random/RandomSource';
import { MAX_TIME, TimeOrderedClock } from './TimeOrderedClock';

/** Crockford's base 32: no I, L, O or U (ULID spec, "Encoding"). */
export const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Random bits of a ULID, after its 48 bits of time. */
export const ULID_RANDOM_BITS = 80;

/** Characters of a ULID: 10 for the time, 16 for the random part. */
export const ULID_LENGTH = 26;

function encode(value: bigint, length: number): string {
  let rest = value;
  let text = '';
  for (let i = 0; i < length; i++) {
    text = (CROCKFORD[Number(rest & 31n)] ?? '0') + text;
    rest >>= 5n;
  }
  return text;
}

/**
 * ULIDs: 48 bits of time, 80 random bits, written in 26 characters of Crockford's base 32.
 * IDs made one after the other always sort in that order, even within a millisecond.
 */
export class UlidGenerator {
  readonly #clock: TimeOrderedClock;

  constructor(source: RandomSource) {
    this.#clock = new TimeOrderedClock(source, ULID_RANDOM_BITS);
  }

  /** The ULID in capitals, as the spec writes it. */
  next(now: number): string {
    const { time, random } = this.#clock.next(now);
    return encode(BigInt(time), 10) + encode(random, 16);
  }
}

/**
 * The time written in a ULID, in milliseconds; `undefined` for any other text. Lowercase is
 * read, and so are the letters Crockford maps to digits (I and L to 1, O to 0).
 */
export function timeOfUlid(text: string): number | undefined {
  const upper = text.trim().toUpperCase().replace(/[IL]/g, '1').replaceAll('O', '0');
  if (upper.length !== ULID_LENGTH) {
    return undefined;
  }
  let time = 0;
  for (const char of upper.slice(0, 10)) {
    const digit = CROCKFORD.indexOf(char);
    if (digit < 0) return undefined;
    time = time * 32 + digit;
  }
  for (const char of upper.slice(10)) {
    if (!CROCKFORD.includes(char)) return undefined;
  }
  return time <= MAX_TIME ? time : undefined;
}
