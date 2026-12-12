import { DateFormats } from '../../engines/dates/output/DateFormats';
import type { DateLocale, DiscordStyle, Reading } from '../../engines/dates/Reading';
import type { DatePreset } from './aliases';
import type { DateTexts } from './texts';

export type RowId =
  'full' | 'seconds' | 'milliseconds' | 'isoUtc' | 'isoOffset' | 'rfc2822' | 'relative' | 'week';

export interface ResultRow {
  readonly id: RowId;
  readonly label: string;
  /** What the line shows. */
  readonly value: string;
  /** A second, quieter part of the value: `2026-W50-5`. */
  readonly sub?: string;
  /** What « Copier » copies (A10). */
  readonly copy: string;
  /** A line of words (body font) rather than a code (fixed width). */
  readonly words: boolean;
}

const TIMESTAMP_FIRST: readonly RowId[] = [
  'seconds',
  'milliseconds',
  'full',
  'isoUtc',
  'isoOffset',
  'rfc2822',
  'relative',
  'week',
];
const DATE_FIRST: readonly RowId[] = [
  'full',
  'seconds',
  'milliseconds',
  'isoUtc',
  'isoOffset',
  'rfc2822',
  'relative',
  'week',
];

/** The line an alias puts first (spec § 1). */
const LEAD: Readonly<Record<DatePreset, RowId | undefined>> = {
  auto: undefined,
  unix: 'seconds',
  iso: 'isoOffset',
  relative: 'relative',
};

/**
 * The order of the lines (spec 2.4): a timestamp gives the full date first, a date or an
 * expression gives the timestamps first; an alias puts its own line on top.
 */
export function rowOrder(reading: Reading, preset: DatePreset): readonly RowId[] {
  const base = reading.source.kind === 'timestamp' ? DATE_FIRST : TIMESTAMP_FIRST;
  const lead = LEAD[preset];
  return lead === undefined ? base : [lead, ...base.filter((id) => id !== lead)];
}

export interface RowContext {
  readonly zone: string;
  readonly locale: DateLocale;
  /** "Now" for the relative line. */
  readonly now: Temporal.Instant;
  readonly t: DateTexts;
}

export function resultRows(
  reading: Reading,
  preset: DatePreset,
  { zone, locale, now, t }: RowContext,
): readonly ResultRow[] {
  const { instant } = reading;
  const build = (id: RowId): ResultRow => {
    const label = t.rows[id];
    switch (id) {
      case 'full': {
        const value = DateFormats.full(instant, zone, locale);
        return { id, label, value, copy: value, words: true };
      }
      case 'seconds': {
        const value = DateFormats.seconds(instant);
        return { id, label, value, copy: value, words: false };
      }
      case 'milliseconds': {
        const value = DateFormats.milliseconds(instant);
        return { id, label, value, copy: value, words: false };
      }
      case 'isoUtc': {
        const value = DateFormats.isoUtc(instant);
        return { id, label, value, copy: value, words: false };
      }
      case 'isoOffset': {
        const value = DateFormats.isoOffset(instant, zone);
        return { id, label, value, copy: value, words: false };
      }
      case 'rfc2822': {
        const value = DateFormats.rfc2822(instant);
        return { id, label, value, copy: value, words: false };
      }
      case 'relative': {
        const value = DateFormats.relative(instant, now, zone, locale);
        return { id, label, value, copy: value, words: true };
      }
      case 'week': {
        const week = DateFormats.isoWeek(instant, zone);
        return {
          id,
          label,
          value: t.weekValue(week.week, week.dayOfYear),
          sub: week.code,
          copy: week.code,
          words: true,
        };
      }
    }
  };
  return rowOrder(reading, preset).map(build);
}

/** The Discord line (D-069 § 2): the tag to copy and what Discord will show. */
export function discordRow(
  reading: Reading,
  style: DiscordStyle,
  { zone, locale, now }: Omit<RowContext, 't'>,
): { readonly tag: string; readonly preview: string } {
  return {
    tag: DateFormats.discordTag(reading.instant, style),
    preview: DateFormats.discordPreview(reading.instant, style, now, zone, locale),
  };
}
