import { DateError } from '../dates/DateError';
import { WallClock } from '../dates/input/WallClock';
import type { TemporalApi } from '../dates/TemporalProvider';
import { TIME_ZONE_LIMITS } from './TimeZoneLimits';

/** What a date and a time typed in a zone give: an instant, or why none. */
export type Placement =
  | {
      readonly status: 'ok';
      readonly instant: Temporal.Instant;
      /** The time does not exist (clocks go forward) or happens twice (clocks go back). */
      readonly note: 'gap' | 'overlap' | undefined;
    }
  | { readonly status: 'invalid' | 'out-of-range' };

/** What a zone's clock says at an instant. */
export interface ZoneMoment {
  readonly zone: string;
  /** The local date, `2026-12-11`. */
  readonly date: string;
  /** The local time, `14:30:08`. */
  readonly time: string;
  /** `+01:00`, as Temporal writes it. */
  readonly offset: string;
  readonly offsetMinutes: number;
  /** « CET », « EST »: none where the zone only has a name made of its offset. */
  readonly abbreviation: string | undefined;
  /** Clocks are ahead of the zone's winter time (or of its standard time, south of the equator). */
  readonly dst: boolean;
  /** Calendar days from the reference zone's date: `+1` is tomorrow there. */
  readonly dayShift: number;
}

/** Languages that name the zones of their region: `en-GB` says CET, `en-IN` says IST. */
const ABBREVIATION_LOCALES = ['en-US', 'en-GB', 'en-AU', 'en-IN'] as const;

/** « GMT+9 », « UTC-3 »: an offset, not an abbreviation. */
const NUMERIC_NAME = /^(GMT|UTC)[+\-\u2212]/;

const DATE = /^(\d{4,6})-(\d{2})-(\d{2})$/;
const TIME = /^(\d{2}):(\d{2})$/;

/**
 * Where a wall-clock time lands on the timeline, and what the clocks of the zones say at
 * an instant. Built on the date converter's `WallClock`: the same rules for the hours that
 * clocks skip or repeat.
 */
export class ZoneClock {
  private readonly wall: WallClock;

  constructor(temporal: TemporalApi) {
    this.wall = new WallClock(temporal);
  }

  /** The instant of `date` (`2026-12-11`) and `time` (`14:30`), as the fields of a form give them. */
  place(date: string, time: string, zone: string): Placement {
    const day = DATE.exec(date);
    const hour = TIME.exec(time);
    if (day === null || hour === null) return { status: 'invalid' };
    const [year, month, dayOfMonth] = [Number(day[1]), Number(day[2]), Number(day[3])];
    const [hours, minutes] = [Number(hour[1]), Number(hour[2])];
    if (hours > 23 || minutes > 59) return { status: 'invalid' };
    if (year < TIME_ZONE_LIMITS.firstYear || year > TIME_ZONE_LIMITS.lastYear) {
      return { status: 'out-of-range' };
    }
    try {
      const wall = this.wall.dateTime(
        { year, month, day: dayOfMonth },
        { hour: hours, minute: minutes, second: 0, fraction: 0 },
      );
      const placed = this.wall.place(wall, zone, 'earlier');
      const code = placed.notes[0]?.code;
      return {
        status: 'ok',
        instant: placed.instant,
        note: code === 'gap' || code === 'overlap' ? code : undefined,
      };
    } catch (error) {
      if (error instanceof DateError) return { status: 'invalid' };
      throw error;
    }
  }
  /** The clock of `zone` at `instant`, with its day counted from the `reference` zone's. */
  moment(instant: Temporal.Instant, zone: string, reference: string): ZoneMoment {
    const at = instant.toZonedDateTimeISO(zone);
    const there = instant.toZonedDateTimeISO(reference);
    return {
      zone,
      date: at.toPlainDate().toString(),
      time: at.toPlainTime().toString({ smallestUnit: 'second' }),
      offset: at.offset,
      offsetMinutes: at.offsetNanoseconds / 60_000_000_000,
      abbreviation: abbreviationAt(instant, zone),
      dst: at.offsetNanoseconds > this.standardOffset(at),
      dayShift: at.toPlainDate().since(there.toPlainDate(), { largestUnit: 'days' }).days,
    };
  }

  /** The smaller of the offsets of January and July: the zone's winter or standard time. */
  private standardOffset(at: Temporal.ZonedDateTime): number {
    const january = at.with({ month: 1, day: 1, hour: 12 }).offsetNanoseconds;
    const july = at.with({ month: 7, day: 1, hour: 12 }).offsetNanoseconds;
    return Math.min(january, july);
  }
}

/** One formatter per language and zone: building one costs more than using it. */
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterOf(locale: string, zone: string): Intl.DateTimeFormat {
  const key = `${locale}|${zone}`;
  let formatter = formatters.get(key);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: 'short' });
    formatters.set(key, formatter);
  }
  return formatter;
}

function abbreviationAt(instant: Temporal.Instant, zone: string): string | undefined {
  for (const locale of ABBREVIATION_LOCALES) {
    const name = formatterOf(locale, zone)
      .formatToParts(instant.epochMilliseconds)
      .find((part) => part.type === 'timeZoneName')?.value;
    if (name !== undefined && !NUMERIC_NAME.test(name)) return name;
  }
  return undefined;
}
