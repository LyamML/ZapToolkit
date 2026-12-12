import type { DateError } from './DateError';

/** The languages the page speaks; the readers understand both whatever the page shows. */
export type DateLocale = 'en' | 'fr';

export type TimestampUnit = 's' | 'ms' | 'us' | 'ns';

/** « Auto · s · ms · µs · ns » (spec § 2.5). */
export type UnitChoice = 'auto' | TimestampUnit;

export type DayMonthOrder = 'day-month' | 'month-day';

/** Which of the two instants a repeated wall-clock time means (A7). */
export type Disambiguation = 'earlier' | 'later';

/** The styles of a Discord timestamp tag, `<t:SECONDS:STYLE>` (D-069 § 2). */
export const DISCORD_STYLES = ['t', 'T', 'd', 'D', 'f', 'F', 'R'] as const;
export type DiscordStyle = (typeof DISCORD_STYLES)[number];

export function isDiscordStyle(value: string): value is DiscordStyle {
  return (DISCORD_STYLES as readonly string[]).includes(value);
}

/** The units of a relative expression, as `Temporal.Duration` names them. */
export type RelativeUnit = 'seconds' | 'minutes' | 'hours' | 'days' | 'weeks' | 'months' | 'years';

export interface ReadOptions {
  readonly locale: DateLocale;
  /** The browser's region is the United States: an English page then reads month / day. */
  readonly usRegion: boolean;
  readonly unit: UnitChoice;
  /** The order the user chose with « Lire 4 mars » (A3), over the page's. */
  readonly order?: DayMonthOrder | undefined;
  readonly disambiguation: Disambiguation;
  /** The reading time zone (IANA name): a date without an offset is read there. */
  readonly zone: string;
  /** "Now", for « maintenant », « dans 2 semaines » and a date without a year. */
  readonly now: Temporal.Instant;
}

export interface TimestampSource {
  readonly kind: 'timestamp';
  readonly unit: TimestampUnit;
  /** The unit came from the number of digits (Auto), not from the user. */
  readonly guessed: boolean;
  /** Digits of the whole part, sign left out. */
  readonly digits: number;
  /** The text was a Discord tag; its style, if it had one. */
  readonly discord?: { readonly style: DiscordStyle | undefined };
}

/** What a day / month reading chose, for a numeric date (spec § 2.6, point 3). */
export interface OrderChoice {
  readonly used: DayMonthOrder;
  /** Why: the page's order, the user's choice, or the only order that gives a date. */
  readonly reason: 'page' | 'user' | 'only';
  /** The other reading, when it gives a date too: « Lire 4 mars ». */
  readonly alternative?: { readonly month: number; readonly day: number };
}

export interface DateSource {
  readonly kind: 'date';
  readonly hasTime: boolean;
  /** The zone the wall clock was read in: the written offset or zone, else the reading zone. */
  readonly zone: string;
  /** The text carried its own offset (`Z`, `+05:00`, `GMT`) or zone (`[Asia/Tokyo]`): A8. */
  readonly written?: 'offset' | 'zone';
  readonly order?: OrderChoice;
  /** A time alone (`14:30`): today, in the reading zone. */
  readonly timeOnly?: boolean;
}

export interface RelativeSource {
  readonly kind: 'relative';
  /** Signed: `-3` days is « il y a 3 jours ». 0 seconds is « maintenant ». */
  readonly amount: number;
  readonly unit: RelativeUnit;
  /** « hier », « demain »… : a day, read at midnight. */
  readonly midnight: boolean;
}

export type ReadingSource = TimestampSource | DateSource | RelativeSource;

/** Something the user must know about the reading, said next to it (spec § 2.7). */
export type ReadingNote =
  /** A6: the wall-clock time does not exist that day (clocks go forward). */
  | {
      readonly code: 'gap';
      readonly zone: string;
      readonly requested: Temporal.PlainTime;
      readonly taken: Temporal.PlainTime;
    }
  /** A7: the wall-clock time happens twice (clocks go back). */
  | {
      readonly code: 'overlap';
      readonly zone: string;
      readonly time: Temporal.PlainTime;
      readonly chosen: Disambiguation;
      readonly earlierOffset: string;
      readonly laterOffset: string;
    }
  /** E5: a year outside 0001–9999, written in extended ISO years. */
  | { readonly code: 'extended-year' }
  /** « dans 1 mois » on 31 January: the month has no 31st, its last day is taken. */
  | { readonly code: 'month-end'; readonly day: number; readonly taken: Temporal.PlainDate }
  /** « lundi 11 décembre 2026 » when the 11th is a Friday: `written`, `actual` from 1 (Monday). */
  | { readonly code: 'weekday-mismatch'; readonly written: number; readonly actual: number }
  /** Digits past the nanosecond, dropped. */
  | { readonly code: 'truncated' }
  /** `[u-ca=hebrew]`: the date is read in the ISO calendar, the one written is not used. */
  | { readonly code: 'calendar-ignored'; readonly calendar: string };

export interface Reading {
  readonly instant: Temporal.Instant;
  readonly source: ReadingSource;
  readonly notes: readonly ReadingNote[];
}

export type ReadOutcome =
  | { readonly status: 'empty' }
  | { readonly status: 'ok'; readonly reading: Reading }
  | { readonly status: 'error'; readonly error: DateError };
