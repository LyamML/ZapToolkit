/** The limits of the date converter (spec § 4). */
export const DATE_LIMITS = {
  /** Characters read at most: checked before any expression runs (E7, ReDoS). */
  maxInputLength: 100,
  /** Digits of a timestamp at most (E4): 19 digits of nanoseconds reach year 2286. */
  maxDigits: 19,
  /** Nanoseconds from 1970 that Temporal can hold, either way (E5). */
  maxEpochNanoseconds: 8_640_000_000_000_000_000_000n,
  /** Time zones listed under the results (spec § 2.4). */
  maxZones: 8,
} as const;
