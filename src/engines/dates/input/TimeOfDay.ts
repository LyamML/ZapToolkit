import { DateError } from '../DateError';

export interface TimeFields {
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  /** Nanoseconds within the second. */
  readonly fraction: number;
}

/**
 * A time of day in every way the page lists: `14:30`, `14:30:08.250`, `14h30`, `14 h`,
 * `2:30 PM`, `2 pm`. One capture group: the time as written. The text it reads is
 * already folded (lower case).
 */
export const TIME_PATTERN =
  '(\\d{1,2}(?::\\d{2}(?::\\d{2}(?:[.,]\\d{1,9})?)?(?: ?[ap]\\.?m\\.?)?| ?h(?: ?\\d{2})?| ?[ap]\\.?m\\.?))';

const CLOCK = /^(\d{1,2})(?::(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?)?(?: ?([ap])\.?m\.?)?$/;
const FRENCH = /^(\d{1,2}) ?h(?: ?(\d{2}))?$/;

/** The fields of a time matched by `TIME_PATTERN`; E2 when one is out of range. */
export function readTime(written: string): TimeFields {
  const french = FRENCH.exec(written);
  const clock = french === null ? CLOCK.exec(written) : null;
  const parts = french ?? clock;
  /* v8 ignore next -- the pattern only lets these two shapes through */
  if (parts === null) throw new DateError('unrecognised');
  let hour = Number(parts[1]);
  const minute = Number(parts[2] ?? 0);
  const second = Number(clock?.[3] ?? 0);
  const fraction = Number((clock?.[4] ?? '').padEnd(9, '0'));
  const meridiem = clock?.[5];
  const invalid = new DateError('invalid-time', { time: written });
  if (meridiem !== undefined) {
    if (hour < 1 || hour > 12) throw invalid;
    hour = (hour % 12) + (meridiem === 'p' ? 12 : 0);
  }
  if (hour > 23 || minute > 59 || second > 59) throw invalid;
  return { hour, minute, second, fraction };
}

/** Nanoseconds split the way Temporal's time fields want them. */
export function timeLike(time: TimeFields): {
  hour: number;
  minute: number;
  second: number;
  millisecond: number;
  microsecond: number;
  nanosecond: number;
} {
  return {
    hour: time.hour,
    minute: time.minute,
    second: time.second,
    millisecond: Math.floor(time.fraction / 1_000_000),
    microsecond: Math.floor(time.fraction / 1_000) % 1_000,
    nanosecond: time.fraction % 1_000,
  };
}

export const MIDNIGHT: TimeFields = { hour: 0, minute: 0, second: 0, fraction: 0 };
