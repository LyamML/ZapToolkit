import { ContentLines } from './ContentLines';
import { FieldEscaper } from './FieldEscaper';
import type { FieldIssue } from './FieldIssue';
import type { QrContent } from './QrContent';

export interface EventFields {
  readonly title: string;
  /** Entered in local time; written in UTC (or as a local date for an all-day event). */
  readonly start: Date | undefined;
  /** Optional. For an all-day event, the last day included. */
  readonly end?: Date | undefined;
  readonly allDay?: boolean;
  readonly location?: string;
  readonly description?: string;
}

/** What a `.ics` file needs on top of the fields (RFC 5545 requires UID and DTSTAMP). */
export interface IcsFileOptions {
  readonly uid: string;
  readonly stamp: Date;
  /** Product identifier, required by RFC 5545. */
  readonly productId: string;
}

/** Product identifier of the `.ics` files Zap writes (D-043 § 7), to pass to `toIcsFile`. */
export const ICS_PRODUCT_ID = '-//Zap//QR codes//EN';

const HOUR_MS = 60 * 60 * 1000;

const DATE_TIME = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/;

const pad = (value: number, length = 2): string => String(value).padStart(length, '0');

/** A calendar event, as an iCalendar `VEVENT` (RFC 5545). */
export class EventContent implements QrContent {
  readonly kind = 'event';
  readonly title: string;
  readonly start: Date | undefined;
  readonly end: Date | undefined;
  readonly allDay: boolean;
  readonly location: string;
  readonly description: string;

  constructor(fields: EventFields) {
    this.title = fields.title;
    this.start = fields.start;
    this.end = fields.end;
    this.allDay = fields.allDay ?? false;
    this.location = fields.location ?? '';
    this.description = fields.description ?? '';
  }

  /**
   * Reads the first `VEVENT` of a text (bare or inside a `VCALENDAR`); `undefined` when
   * there is none or its start cannot be read. A `TZID` time is read as local time.
   */
  static parse(text: string): EventContent | undefined {
    const lines = ContentLines.unfold(text.trim());
    const begin = lines.findIndex((line) => /^BEGIN:VEVENT$/i.test(line));
    const end = lines.findIndex((line, index) => index > begin && /^END:VEVENT$/i.test(line));
    if (begin === -1 || end === -1) {
      return undefined;
    }
    const values = new Map<string, string>();
    // Nested components (VALARM…) have properties of their own: they are skipped.
    let depth = 0;
    for (const line of lines.slice(begin + 1, end)) {
      const property = ContentLines.parse(line);
      if (property === undefined) {
        continue;
      }
      if (property.name === 'BEGIN' || property.name === 'END') {
        depth += property.name === 'BEGIN' ? 1 : -1;
      } else if (depth === 0 && !values.has(property.name)) {
        values.set(property.name, property.value);
      }
    }
    const start = EventContent.readDate(values.get('DTSTART') ?? '');
    if (start === undefined) {
      return undefined;
    }
    const readEnd = EventContent.readDate(values.get('DTEND') ?? '');
    // An end that is not after the start means nothing: it is read as no end at all.
    const hasEnd = readEnd !== undefined && readEnd.date.getTime() > start.date.getTime();
    const unescaped = (name: string): string => FieldEscaper.unVText(values.get(name) ?? '');
    return new EventContent({
      title: unescaped('SUMMARY'),
      start: start.date,
      end: !hasEnd
        ? undefined
        : start.allDay
          ? EventContent.addDays(readEnd.date, -1)
          : readEnd.date,
      allDay: start.allDay,
      location: unescaped('LOCATION'),
      description: unescaped('DESCRIPTION'),
    });
  }

  /**
   * The event to save after a reading: a missing end becomes one hour after the start,
   * or the same single day for an all-day event (spec A12). Unchanged without a valid start.
   */
  static fromScanned(content: EventContent): EventContent {
    const start = content.start;
    if (content.end !== undefined || start === undefined || Number.isNaN(start.getTime())) {
      return content;
    }
    return new EventContent({
      title: content.title,
      start,
      end: content.allDay ? start : new Date(start.getTime() + HOUR_MS),
      allDay: content.allDay,
      location: content.location,
      description: content.description,
    });
  }

  validate(): FieldIssue[] {
    const issues: FieldIssue[] = [];
    if (this.title.trim() === '') {
      issues.push({ field: 'title', code: 'required' });
    }
    if (this.start === undefined) {
      issues.push({ field: 'start', code: 'required' });
    } else if (Number.isNaN(this.start.getTime())) {
      issues.push({ field: 'start', code: 'invalid-date' });
    }
    if (this.end !== undefined && Number.isNaN(this.end.getTime())) {
      issues.push({ field: 'end', code: 'invalid-date' });
    } else if (this.endsBeforeStart()) {
      issues.push({ field: 'end', code: 'end-before-start' });
    }
    return issues;
  }

  /** The text of the QR code: a bare `VEVENT`, folded, CRLF line ends. */
  toText(): string {
    return ContentLines.join(this.eventLines([]), { fold: true });
  }

  /**
   * A `.ics` file rewritten from the fields (never the raw text that was read): a
   * `VCALENDAR` with the UID, stamp and product identifier RFC 5545 requires.
   */
  toIcsFile(options: IcsFileOptions): string {
    return ContentLines.file([
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      `PRODID:${FieldEscaper.vText(options.productId)}`,
      ...this.eventLines([
        `UID:${FieldEscaper.vText(options.uid)}`,
        `DTSTAMP:${EventContent.utc(options.stamp)}`,
      ]),
      'END:VCALENDAR',
    ]);
  }

  private eventLines(extra: readonly string[]): string[] {
    const start = this.start;
    if (start === undefined || Number.isNaN(start.getTime())) {
      throw new RangeError('An event needs a valid start');
    }
    const lines = ['BEGIN:VEVENT', ...extra, `SUMMARY:${FieldEscaper.vText(this.title)}`];
    lines.push(this.dateLine('DTSTART', start));
    if (this.end !== undefined) {
      lines.push(
        this.dateLine('DTEND', this.allDay ? EventContent.addDays(this.end, 1) : this.end),
      );
    }
    if (this.location !== '') {
      lines.push(`LOCATION:${FieldEscaper.vText(this.location)}`);
    }
    if (this.description !== '') {
      lines.push(`DESCRIPTION:${FieldEscaper.vText(this.description)}`);
    }
    lines.push('END:VEVENT');
    return lines;
  }

  private dateLine(name: string, date: Date): string {
    return this.allDay
      ? `${name};VALUE=DATE:${EventContent.localDay(date)}`
      : `${name}:${EventContent.utc(date)}`;
  }

  private endsBeforeStart(): boolean {
    if (this.start === undefined || this.end === undefined) {
      return false;
    }
    return this.allDay
      ? EventContent.localDay(this.end) < EventContent.localDay(this.start)
      : this.end.getTime() < this.start.getTime();
  }

  private static utc(date: Date): string {
    return (
      `${pad(date.getUTCFullYear(), 4)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
      `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
    );
  }

  private static localDay(date: Date): string {
    return `${pad(date.getFullYear(), 4)}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  }

  /** Calendar days, in local time (a day is not always 24 hours). */
  private static addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  }

  /** Reads `YYYYMMDD` (all-day), `YYYYMMDDTHHMMSS` (local) or `YYYYMMDDTHHMMSSZ` (UTC). */
  private static readDate(value: string): { date: Date; allDay: boolean } | undefined {
    const match = DATE_TIME.exec(value);
    if (match === null) {
      return undefined;
    }
    const [year = 0, month = 1, day = 1, hours, minutes = 0, seconds = 0] = match
      .slice(1, 7)
      .map((part: string | undefined) => (part === undefined ? undefined : Number(part)));
    const utc = value.endsWith('Z');
    const date =
      hours === undefined
        ? new Date(year, month - 1, day)
        : utc
          ? new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds))
          : new Date(year, month - 1, day, hours, minutes, seconds);
    // Date rolls impossible values over (13th month, 25 h…): read them back to refuse them.
    const read = utc
      ? [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(), date.getUTCHours()]
      : [date.getFullYear(), date.getMonth() + 1, date.getDate(), date.getHours()];
    const readMinutes = utc ? date.getUTCMinutes() : date.getMinutes();
    const expected = [year, month, day, hours ?? 0];
    if (read.some((part, index) => part !== expected[index]) || readMinutes !== minutes) {
      return undefined;
    }
    return { date, allDay: hours === undefined };
  }
}
