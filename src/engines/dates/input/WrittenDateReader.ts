import { DateError } from '../DateError';
import type { Reading, ReadingNote } from '../Reading';
import type { TemporalApi } from '../TemporalProvider';
import { alternation, MONTHS, own, WEEKDAY_EXTRA, WEEKDAYS } from './DateWords';
import type { InputReader, ReaderInput } from './InputReader';
import { fullYear } from './NumericDateReader';
import { readOffset } from './Offset';
import { readTime, TIME_PATTERN } from './TimeOfDay';
import { WallClock } from './WallClock';

/** The zones RFC 2822 allows by name, and numeric offsets (`+0100`, `+01:00`). */
const ZONE_NAMES: Readonly<Record<string, string>> = {
  gmt: '+00:00',
  utc: '+00:00',
  ut: '+00:00',
  z: '+00:00',
  est: '-05:00',
  edt: '-04:00',
  cst: '-06:00',
  cdt: '-05:00',
  mst: '-07:00',
  mdt: '-06:00',
  pst: '-08:00',
  pdt: '-07:00',
};

const MONTH = `(${alternation(MONTHS)})\\.?`;
const WEEKDAY = `(?:(${alternation(WEEKDAYS, WEEKDAY_EXTRA)})\\.?,? )?`;
const DAY = '(\\d{1,2})(?:er|st|nd|rd|th)?';
const ZONE = `(${alternation(ZONE_NAMES)}|[+-]\\d{2}:?\\d{2})`;

/**
 * `vendredi 11 déc. 2026 à 14 h 30`, `1er mars`, `December 11, 2026`, `11 Dec 2026`, and
 * RFC 2822 (`Fri, 11 Dec 2026 13:32:08 GMT`), which is the same shape with a zone.
 * The text is folded: accents and case do not matter.
 */
const WRITTEN = new RegExp(
  `^${WEEKDAY}(?:${DAY} ${MONTH}|${MONTH} ${DAY},?)(?: (\\d{4}|\\d{2}))?` +
    `(?:(?: ?, ?| (?:a|at) | )${TIME_PATTERN})?(?: ?${ZONE})?$`,
);

export class WrittenDateReader implements InputReader {
  private readonly clock: WallClock;

  constructor(temporal: TemporalApi) {
    this.clock = new WallClock(temporal);
  }

  read({ folded, options }: ReaderInput): Reading | undefined {
    const parts = WRITTEN.exec(folded);
    if (parts === null) return undefined;
    const [, weekday, dayFirst, monthAfter, monthFirst, dayAfter, yearText, time, zone] = parts;
    const day = Number(dayFirst ?? dayAfter);
    const month = own(MONTHS, monthAfter ?? monthFirst ?? '') ?? 0;
    const today = options.now.toZonedDateTimeISO(options.zone).year;
    if (yearText?.length === 2) {
      throw new DateError('two-digit-year', { year: fullYear(Number(yearText), today) });
    }
    const year = yearText === undefined ? today : Number(yearText);
    const fields = time === undefined ? undefined : readTime(time);
    const wall = this.clock.dateTime({ year, month, day }, fields);
    const notes: ReadingNote[] = [];
    const written =
      weekday === undefined ? undefined : (own(WEEKDAYS, weekday) ?? own(WEEKDAY_EXTRA, weekday));
    if (written !== undefined && written !== wall.dayOfWeek) {
      notes.push({ code: 'weekday-mismatch', written, actual: wall.dayOfWeek });
    }
    const hasTime = fields !== undefined;
    if (zone !== undefined) {
      const offset = own(ZONE_NAMES, zone) ?? readOffset(zone);
      return {
        instant: this.clock.atOffset(wall, offset),
        source: { kind: 'date', hasTime, zone: offset, written: 'offset' },
        notes,
      };
    }
    const placed = this.clock.place(wall, options.zone, options.disambiguation);
    return {
      instant: placed.instant,
      source: { kind: 'date', hasTime, zone: options.zone },
      notes: [...placed.notes, ...notes],
    };
  }
}
