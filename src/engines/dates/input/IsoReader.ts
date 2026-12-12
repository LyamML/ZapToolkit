import { DateError } from '../DateError';
import type { Reading, ReadingNote } from '../Reading';
import type { TemporalApi } from '../TemporalProvider';
import type { InputReader, ReaderInput } from './InputReader';
import { readOffset } from './Offset';
import { MIDNIGHT, type TimeFields } from './TimeOfDay';
import { WallClock } from './WallClock';

/**
 * ISO 8601 / RFC 3339 / RFC 9557: `2026-12-11`, `2026-12-11T14:32:08.5+01:00`,
 * `2026-12-11 14:32Z`, `…[Europe/Paris]`, `…[!Europe/Paris][u-ca=iso8601]`,
 * `+012345-01-01`. Anchored, no nested repeats.
 */
const CALENDAR =
  /^([+-]\d{6}|\d{4})-(\d{2})-(\d{2})(?:[t ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,30}))?)? ?(z|[+-]\d{2}(?::?\d{2})?)?)?((?:\[[^\]\s]{1,64}\]){0,4})$/;
/** The bracketed annotations, read from the text as typed: a zone keeps its case. */
const ANNOTATIONS = /((?:\[[^\]\s]{1,64}\]){0,4})$/;
const ANNOTATION = /\[(!?)([^\]\s]{1,64})\]/g;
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
    const [, year = '', month = '', day = '', hour, minute, second, fraction = '', offset] = parts;
    // RFC 3339: the year zero has no sign; `-000000` is not a year.
    if (year === '-000000') throw new DateError('unrecognised');
    const { zone, calendar } = annotations(ANNOTATIONS.exec(text)?.[1] ?? '');
    const notes: ReadingNote[] = [];
    if (calendar !== undefined && calendar.toLowerCase() !== 'iso8601') {
      notes.push({ code: 'calendar-ignored', calendar });
    }
    // Past the nanosecond, digits are cut, as for a timestamp.
    if (/[1-9]/.test(fraction.slice(9))) notes.push({ code: 'truncated' });
    const time: TimeFields =
      hour === undefined
        ? MIDNIGHT
        : {
            hour: Number(hour),
            minute: Number(minute),
            second: Number(second ?? 0),
            fraction: Number(fraction.slice(0, 9).padEnd(9, '0')),
          };
    if (time.hour > 23 || time.minute > 59 || time.second > 59) {
      const written = /[t ](\d{2}:\d{2}(?::\d{2})?)/.exec(text.toLowerCase())?.[1];
      throw new DateError('invalid-time', written === undefined ? {} : { time: written });
    }
    const fixed = offset === undefined ? undefined : offset === 'z' ? '+00:00' : readOffset(offset);
    if (zone !== undefined && !this.clock.knowsZone(zone)) {
      throw new DateError('unknown-zone', { zone });
    }
    const wall = this.clock.dateTime(
      { year: Number(year), month: Number(month), day: Number(day) },
      time,
    );
    const hasTime = hour !== undefined;
    if (fixed !== undefined) {
      const instant = this.clock.atOffset(wall, fixed);
      if (zone === undefined) {
        return {
          instant,
          source: { kind: 'date', hasTime, zone: fixed, written: 'offset' },
          notes,
        };
      }
      // RFC 9557: an offset and a zone that disagree make no instant; `Z` only gives the instant.
      if (offset !== 'z' && instant.toZonedDateTimeISO(zone).offset !== fixed) {
        throw new DateError('offset-mismatch', { offset: fixed, zone });
      }
      return { instant, source: { kind: 'date', hasTime, zone, written: 'zone' }, notes };
    }
    if (zone !== undefined) {
      const placed = this.clock.place(wall, zone, options.disambiguation);
      return {
        instant: placed.instant,
        source: { kind: 'date', hasTime, zone, written: 'zone' },
        notes: [...placed.notes, ...notes],
      };
    }
    const placed = this.clock.place(wall, options.zone, options.disambiguation);
    return {
      instant: placed.instant,
      source: { kind: 'date', hasTime, zone: options.zone },
      notes: [...placed.notes, ...notes],
    };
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

/**
 * The annotations of RFC 9557: a zone first (`[Europe/Paris]`, `[!Europe/Paris]`), then
 * `key=value` ones. The calendar (`u-ca`) is kept to be said; an unknown key is ignored,
 * unless marked critical (`!`), which Zap cannot honour.
 */
function annotations(written: string): { zone?: string; calendar?: string } {
  const found: { zone?: string; calendar?: string } = {};
  let first = true;
  for (const [, critical, content = ''] of written.matchAll(ANNOTATION)) {
    const equals = content.indexOf('=');
    if (equals === -1) {
      if (!first) throw new DateError('unrecognised');
      found.zone = content;
    } else {
      const key = content.slice(0, equals).toLowerCase();
      if (key === 'u-ca') found.calendar ??= content.slice(equals + 1);
      else if (critical === '!') throw new DateError('unrecognised');
    }
    first = false;
  }
  return found;
}
