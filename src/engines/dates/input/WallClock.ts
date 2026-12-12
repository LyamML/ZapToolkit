import { DateError } from '../DateError';
import type { Disambiguation, ReadingNote } from '../Reading';
import type { TemporalApi } from '../TemporalProvider';
import { MIDNIGHT, timeLike, type TimeFields } from './TimeOfDay';

export interface DateFields {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export interface Placed {
  readonly instant: Temporal.Instant;
  readonly notes: readonly ReadingNote[];
}

/**
 * Turns the fields read from a text into an instant: checks the calendar (E2 names the
 * wrong part) and places a wall-clock time in its time zone, saying when that time does
 * not exist or exists twice (A6, A7).
 */
/** Whether Temporal knows the zone (IANA name or offset): the one check of a zone name. */
export function knowsZone(temporal: TemporalApi, zone: string): boolean {
  try {
    temporal.Now.zonedDateTimeISO(zone);
    return true;
  } catch {
    return false;
  }
}

export class WallClock {
  constructor(private readonly temporal: TemporalApi) {}

  /** The date, checked part by part: « Il n'y a pas de 13e mois » rather than a vague no. */
  date(fields: DateFields): Temporal.PlainDate {
    const { year, month, day } = fields;
    if (month < 1 || month > 12) throw new DateError('invalid-month', { month });
    const first = this.inRange(() => this.temporal.PlainDate.from({ year, month, day: 1 }));
    if (!this.exists(fields)) throw new DateError('invalid-day', { year, month, day });
    return first.with({ day });
  }

  /** Whether the month has that day: the one check of the days of a month. */
  exists({ year, month, day }: DateFields): boolean {
    if (month < 1 || month > 12 || day < 1) return false;
    try {
      return day <= this.temporal.PlainYearMonth.from({ year, month }).daysInMonth;
    } catch {
      return false;
    }
  }

  /** The date and time, checked; midnight when there is no time. */
  dateTime(fields: DateFields, time: TimeFields = MIDNIGHT): Temporal.PlainDateTime {
    const date = this.date(fields);
    return this.inRange(() => date.toPlainDateTime(timeLike(time)));
  }

  /**
   * The instant of a wall-clock time in a zone. In the hour that clocks skip, the time is
   * moved forward by the gap (Temporal's "compatible"); in the hour they repeat, the first
   * one unless `later` is asked. Both are said by a note.
   */
  place(wall: Temporal.PlainDateTime, zone: string, choice: Disambiguation): Placed {
    const earlier = this.inRange(() => wall.toZonedDateTime(zone, { disambiguation: 'earlier' }));
    const later = this.inRange(() => wall.toZonedDateTime(zone, { disambiguation: 'later' }));
    if (earlier.epochNanoseconds === later.epochNanoseconds) {
      return { instant: earlier.toInstant(), notes: [] };
    }
    if (!earlier.toPlainDateTime().equals(wall)) {
      return {
        instant: later.toInstant(),
        notes: [
          {
            code: 'gap',
            zone,
            requested: wall.toPlainTime(),
            taken: later.toPlainTime(),
          },
        ],
      };
    }
    const chosen = choice === 'later' ? later : earlier;
    return {
      instant: chosen.toInstant(),
      notes: [
        {
          code: 'overlap',
          zone,
          time: wall.toPlainTime(),
          chosen: choice,
          earlierOffset: earlier.offset,
          laterOffset: later.offset,
        },
      ],
    };
  }

  /** The instant of a wall-clock time at a fixed offset (`+05:00`, `Z` as `+00:00`). */
  atOffset(wall: Temporal.PlainDateTime, offset: string): Temporal.Instant {
    return this.inRange(() => wall.toZonedDateTime(offset).toInstant());
  }

  /** Whether the zone exists (IANA name or offset). */
  knowsZone(zone: string): boolean {
    return knowsZone(this.temporal, zone);
  }

  /** Runs a Temporal call; its RangeError past the limits of Temporal is E5. */
  inRange<T>(run: () => T): T {
    try {
      return run();
    } catch (error) {
      if (error instanceof RangeError) throw new DateError('out-of-range');
      /* v8 ignore next -- Temporal only throws RangeError and TypeError on bad input */
      throw error;
    }
  }
}
