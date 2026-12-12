import { DateError } from '../DateError';
import type { Reading } from '../Reading';
import type { TemporalApi } from '../TemporalProvider';
import type { InputReader, ReaderInput } from './InputReader';
import { MIDNIGHT, type TimeFields } from './TimeOfDay';
import { WallClock } from './WallClock';

/**
 * ISO 8601 / RFC 3339 / RFC 9557: `2026-12-11`, `2026-12-11T14:32:08.5+01:00`,
 * `2026-12-11 14:32Z`, `…[Europe/Paris]`, `+012345-01-01`. Anchored, no nested repeats.
 */
const CALENDAR =
  /^([+-]\d{6}|\d{4})-(\d{2})-(\d{2})(?:[t ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)? ?(z|[+-]\d{2}(?::?\d{2})?)?)?(?:\[([^\]\s]{1,64})\])?$/;
/** `2026-W50-5`, `2026W505`, `2026-W50`. */
const WEEK = /^(\d{4})-?w(\d{2})(?:-?([1-7]))?$/;
/** `2026-345`. */
const ORDINAL = /^(\d{4})-(\d{3})$/;

export class IsoReader implements InputReader {
  private readonly clock: WallClock;

  constructor(private readonly temporal: TemporalApi) {
    this.clock = new WallClock(temporal);
  }

  read({ folded, text, options }: ReaderInput): Reading | undefined {
    const calendar = CALENDAR.exec(folded);
    if (calendar !== null) return this.calendar(calendar, text, options);
    const week = WEEK.exec(folded);
    if (week !== null) {
      return this.onDate(this.weekDate(week), options);
    }
    const ordinal = ORDINAL.exec(folded);
    if (ordinal !== null) {
      return this.onDate(this.ordinalDate(Number(ordinal[1]), Number(ordinal[2])), options);
    }
    return undefined;
  }

  private calendar(parts: RegExpExecArray, text: string, options: ReaderInput['options']): Reading {
    const [, year = '', month = '', day = '', hour, minute, second, fraction, offset] = parts;
    // The zone keeps its case (`Europe/Paris`): read it from the text as typed.
    const zone = /\[([^\]\s]{1,64})\]$/.exec(text)?.[1];
    const time: TimeFields =
      hour === undefined
        ? MIDNIGHT
        : {
            hour: Number(hour),
            minute: Number(minute),
            second: Number(second ?? 0),
            fraction: Number((fraction ?? '').padEnd(9, '0')),
          };
    if (time.hour > 23 || time.minute > 59 || time.second > 59) {
      const written = /[t ](\d{2}:\d{2}(?::\d{2})?)/.exec(text.toLowerCase())?.[1];
      throw new DateError('invalid-time', written === undefined ? {} : { time: written });
    }
    const wall = this.clock.dateTime(
      { year: Number(year), month: Number(month), day: Number(day) },
      time,
    );
    const hasTime = hour !== undefined;
    if (offset !== undefined) {
      const fixed = offset === 'z' ? '+00:00' : normaliseOffset(offset);
      return {
        instant: this.clock.atOffset(wall, fixed),
        source: { kind: 'date', hasTime, zone: fixed, written: 'offset' },
        notes: [],
      };
    }
    if (zone !== undefined) {
      if (!this.clock.knowsZone(zone)) throw new DateError('unknown-zone', { zone });
      const placed = this.clock.place(wall, zone, options.disambiguation);
      return { ...placed, source: { kind: 'date', hasTime, zone, written: 'zone' } };
    }
    const placed = this.clock.place(wall, options.zone, options.disambiguation);
    return { ...placed, source: { kind: 'date', hasTime, zone: options.zone } };
  }

  private onDate(date: Temporal.PlainDate, options: ReaderInput['options']): Reading {
    const wall = this.clock.inRange(() => date.toPlainDateTime());
    const placed = this.clock.place(wall, options.zone, options.disambiguation);
    return { ...placed, source: { kind: 'date', hasTime: false, zone: options.zone } };
  }

  /** Monday of week 1 is the Monday of the week that holds 4 January (ISO 8601). */
  private weekDate(parts: RegExpExecArray): Temporal.PlainDate {
    const year = Number(parts[1]);
    const week = Number(parts[2]);
    const day = Number(parts[3] ?? 1);
    const weeks = this.temporal.PlainDate.from({ year, month: 12, day: 28 }).weekOfYear ?? 52;
    if (week < 1 || week > weeks) throw new DateError('invalid-week', { year, week });
    const fourth = this.temporal.PlainDate.from({ year, month: 1, day: 4 });
    return fourth.subtract({ days: fourth.dayOfWeek - 1 }).add({ days: (week - 1) * 7 + day - 1 });
  }

  private ordinalDate(year: number, day: number): Temporal.PlainDate {
    const first = this.temporal.PlainDate.from({ year, month: 1, day: 1 });
    if (day < 1 || day > first.daysInYear) {
      throw new DateError('invalid-day-of-year', { year, day });
    }
    return first.add({ days: day - 1 });
  }
}

/** `+0530` and `+05` as `+05:30` and `+05:00`, the form Temporal takes as a zone. */
export function normaliseOffset(offset: string): string {
  const digits = offset.slice(1).replace(':', '');
  return `${offset.slice(0, 1)}${digits.slice(0, 2)}:${digits.slice(2, 4).padEnd(2, '0')}`;
}
