import type { RandomSource } from '../random/RandomSource';
import { randomBigInt } from './RandomBits';

/** Largest time a 48-bit field holds, in milliseconds since 1970 (year 10889). */
export const MAX_TIME = 2 ** 48 - 1;

/** The two parts of a time-ordered ID: when, and the random bits after it. */
export interface TimeOrderedParts {
  readonly time: number;
  readonly random: bigint;
}

/**
 * The time and random parts of UUID v7 and ULID, so that the IDs one session makes always
 * sort in the order they were made (RFC 9562 § 6.2, method 2; ULID "monotonicity").
 *
 * A new millisecond gets fresh random bits. Within the same millisecond, or when the clock
 * goes back, the previous random part plus one is used; if that overflows, the time moves
 * on by one millisecond, with fresh bits.
 */
export class TimeOrderedClock {
  readonly #source: RandomSource;
  readonly #bits: number;
  #last: TimeOrderedParts | undefined;

  constructor(source: RandomSource, randomBits: number) {
    this.#source = source;
    this.#bits = randomBits;
  }

  next(now: number): TimeOrderedParts {
    const time = Math.min(MAX_TIME, Math.max(0, Math.floor(now)));
    const last = this.#last;
    let parts: TimeOrderedParts;
    if (last === undefined || time > last.time) {
      parts = { time, random: randomBigInt(this.#source, this.#bits) };
    } else if (last.random + 1n < 1n << BigInt(this.#bits)) {
      parts = { time: last.time, random: last.random + 1n };
    } else {
      parts = {
        time: Math.min(MAX_TIME, last.time + 1),
        random: randomBigInt(this.#source, this.#bits),
      };
    }
    this.#last = parts;
    return parts;
  }
}
