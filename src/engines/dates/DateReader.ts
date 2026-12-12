import { DateError } from './DateError';
import { DATE_LIMITS } from './DateLimits';
import { fold } from './input/DateWords';
import type { InputReader } from './input/InputReader';
import { IsoReader } from './input/IsoReader';
import { NumericDateReader } from './input/NumericDateReader';
import { RelativeReader } from './input/RelativeReader';
import { TimeReader } from './input/TimeReader';
import { TimestampReader } from './input/TimestampReader';
import { WrittenDateReader } from './input/WrittenDateReader';
import type { ReadOptions, ReadOutcome, Reading } from './Reading';
import type { TemporalApi } from './TemporalProvider';

/** The first and last years an ISO 8601 date writes on four digits. */
const PLAIN_YEARS = { first: 1, last: 9999 } as const;

/**
 * Reads the one field of the converter (spec § 2.6): a timestamp, an ISO, RFC 2822,
 * numeric or written date, or a relative expression, tried in that order. The browser's
 * `Date.parse` is never used: it reads differently from one browser to the next.
 */
export class DateReader {
  private readonly readers: readonly InputReader[];

  constructor(temporal: TemporalApi) {
    this.readers = [
      new TimestampReader(temporal),
      new IsoReader(temporal),
      new TimeReader(temporal),
      new NumericDateReader(temporal),
      new WrittenDateReader(temporal),
      new RelativeReader(temporal),
    ];
  }

  read(text: string, options: ReadOptions): ReadOutcome {
    // Before any expression runs: a long text is refused at once (E7, ReDoS).
    if (text.length > DATE_LIMITS.maxInputLength) {
      return { status: 'error', error: new DateError('too-long') };
    }
    const trimmed = text.trim();
    if (trimmed === '') return { status: 'empty' };
    const input = { text: trimmed, folded: fold(trimmed), options };
    try {
      for (const reader of this.readers) {
        const reading = reader.read(input);
        if (reading !== undefined)
          return { status: 'ok', reading: withYearNote(reading, options.zone) };
      }
      return { status: 'error', error: new DateError('unrecognised') };
    } catch (error) {
      if (error instanceof DateError) return { status: 'error', error };
      /* v8 ignore next -- the readers only throw DateError */
      throw error;
    }
  }
}

/** E5: a year outside 0001–9999 is computed, and said (ISO then writes it on six digits). */
/** The year is checked in UTC and where the date is read: both are written in the results. */
function withYearNote(reading: Reading, zone: string): Reading {
  const plain = (at: string): boolean => {
    const { year } = reading.instant.toZonedDateTimeISO(at);
    return year >= PLAIN_YEARS.first && year <= PLAIN_YEARS.last;
  };
  if (plain('UTC') && plain(zone)) return reading;
  return { ...reading, notes: [...reading.notes, { code: 'extended-year' }] };
}
