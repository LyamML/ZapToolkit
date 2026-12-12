import { DateError } from '../DateError';
import { DATE_LIMITS } from '../DateLimits';
import {
  isDiscordStyle,
  type DiscordStyle,
  type ReadingNote,
  type Reading,
  type TimestampUnit,
} from '../Reading';
import type { TemporalApi } from '../TemporalProvider';
import type { InputReader, ReaderInput } from './InputReader';

/** Nanoseconds in one of each unit. */
export const NANOSECONDS: Readonly<Record<TimestampUnit, bigint>> = {
  s: 1_000_000_000n,
  ms: 1_000_000n,
  us: 1_000n,
  ns: 1n,
};

/** Decimal places that still fall on a whole nanosecond. */
const PLACES: Readonly<Record<TimestampUnit, number>> = { s: 9, ms: 6, us: 3, ns: 0 };

/** A whole or decimal number. */
const NUMBER = /^([+-]?)(\d+)(?:\.(\d+))?$/;
/** The same, its whole part in groups of three (`1 700 000 000`, `1_700_000_000`). */
const GROUPED = /^([+-]?)(\d{1,3}(?:[ _\u00a0\u202f]\d{3})+)(?:\.(\d+))?$/;
const SEPARATOR = /[ _\u00a0\u202f]/g;

/** `<t:1765497600>` or `<t:1765497600:R>`, as Discord writes it, always in seconds (D-069 § 2). */
const DISCORD = /^<t:(-?\d+)(?::([tTdDfFR]))?>$/;

/** The unit guessed from the number of digits, like the references (spec § 2.5). */
export function guessUnit(digits: number): TimestampUnit {
  if (digits <= 11) return 's';
  if (digits <= 14) return 'ms';
  if (digits <= 17) return 'us';
  return 'ns';
}

/**
 * Reads a timestamp exactly: the number becomes a `bigint` of nanoseconds, never a
 * `number`, so 19 digits keep every one of them (`99999999999999999` µs is 16 November
 * 5138, not 1973).
 */
export class TimestampReader implements InputReader {
  constructor(private readonly temporal: TemporalApi) {}

  read({ text, options }: ReaderInput): Reading | undefined {
    const discord = DISCORD.exec(text);
    if (discord !== null) return this.discord(discord[1] ?? '', discord[2]);
    const number = NUMBER.exec(text) ?? GROUPED.exec(text);
    if (number === null) return undefined;
    const [, sign = '', grouped = '', decimals] = number;
    const whole = grouped.replace(SEPARATOR, '');
    const digits = whole.length;
    if (digits > DATE_LIMITS.maxDigits) throw new DateError('too-many-digits');
    const guessed = options.unit === 'auto';
    // The digits of the whole part give the unit: `1700000000000.5` is in milliseconds.
    const unit = options.unit !== 'auto' ? options.unit : guessUnit(digits);
    const kept = (decimals ?? '').slice(0, PLACES[unit]);
    const notes: ReadingNote[] =
      kept.length < (decimals ?? '').length && /[1-9]/.test((decimals ?? '').slice(kept.length))
        ? [{ code: 'truncated' }]
        : [];
    const fraction =
      kept === '' ? 0n : (BigInt(kept) * NANOSECONDS[unit]) / 10n ** BigInt(kept.length);
    const magnitude = BigInt(whole) * NANOSECONDS[unit] + fraction;
    const instant = this.instant(sign === '-' ? -magnitude : magnitude);
    return { instant, source: { kind: 'timestamp', unit, guessed, digits }, notes };
  }

  private discord(seconds: string, style: string | undefined): Reading | undefined {
    if (style !== undefined && !isDiscordStyle(style)) return undefined;
    const digits = seconds.replace(/^[+-]/, '').length;
    if (digits > DATE_LIMITS.maxDigits) throw new DateError('too-many-digits');
    const instant = this.instant(BigInt(seconds) * NANOSECONDS.s);
    const tag: { style: DiscordStyle | undefined } = { style };
    return {
      instant,
      source: { kind: 'timestamp', unit: 's', guessed: false, digits, discord: tag },
      notes: [],
    };
  }

  private instant(nanoseconds: bigint): Temporal.Instant {
    const limit = DATE_LIMITS.maxEpochNanoseconds;
    if (nanoseconds > limit || nanoseconds < -limit) throw new DateError('out-of-range');
    return this.temporal.Instant.fromEpochNanoseconds(nanoseconds);
  }
}
