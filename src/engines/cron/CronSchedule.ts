import type { TemporalApi } from '../dates/TemporalProvider';
import { daysInMonth, type CronExpression } from './CronExpression';

/**
 * How a run meets the changes of time: `gap` when its wall time is skipped (clocks go
 * forward) and it is moved just after, `repeated` when its wall time happens twice (clocks
 * go back) and the first is taken.
 */
export type RunShift = 'none' | 'gap' | 'repeated';

export interface CronRun {
  readonly zoned: Temporal.ZonedDateTime;
  /** The wall time the line asks for, which a skipped hour moves. */
  readonly wall: Temporal.PlainDateTime;
  readonly shift: RunShift;
}

export interface CronRuns {
  readonly runs: readonly CronRun[];
  /** False when fewer runs than asked were found within the years searched. */
  readonly complete: boolean;
}

export interface NextOptions {
  /** The runs listed come strictly after this moment. */
  readonly from: Temporal.Instant;
  /** The IANA time zone whose wall clock the line is read in. */
  readonly zone: string;
  readonly count: number;
}

/** 400 years: the Gregorian calendar repeats, so a day not found by then never comes. */
const YEARS_SEARCHED = 400;
/** A day's first runs may come before the wall time of `from` and still after it: DST. */
const MARGIN_SECONDS = 3 * 3600;

/** When a cron line runs: its next times, on the wall clock of a time zone. */
export class CronSchedule {
  constructor(private readonly temporal: TemporalApi) {}

  next(cron: CronExpression, { from, zone, count }: NextOptions): CronRuns {
    if (cron.isReboot) return { runs: [], complete: false };
    if (count < 1) return { runs: [], complete: true };
    const start = from.toZonedDateTimeISO(zone);
    const times = timesOf(cron);
    const runs: CronRun[] = [];
    let last = from;
    for (let year = start.year; year < start.year + YEARS_SEARCHED; year += 1) {
      for (const month of cron.field('month').values) {
        if (year === start.year && month < start.month) continue;
        const firstDay = year === start.year && month === start.month ? start.day : 1;
        for (let day = firstDay; day <= daysInMonth(year, month); day += 1) {
          if (!cron.runsOn(year, month, day)) continue;
          const isStartDay = year === start.year && month === start.month && day === start.day;
          const earliest = isStartDay
            ? start.hour * 3600 + start.minute * 60 + start.second - MARGIN_SECONDS
            : -1;
          for (const time of times) {
            if (time < earliest) continue;
            const run = this.runAt(year, month, day, time, zone);
            if (this.temporal.Instant.compare(run.zoned.toInstant(), last) <= 0) continue;
            runs.push(run);
            last = run.zoned.toInstant();
            if (runs.length === count) return { runs, complete: true };
          }
        }
      }
    }
    return { runs, complete: false };
  }

  private runAt(year: number, month: number, day: number, time: number, zone: string): CronRun {
    const wall = new this.temporal.PlainDateTime(
      year,
      month,
      day,
      Math.floor(time / 3600),
      Math.floor(time / 60) % 60,
      time % 60,
    );
    const zoned = wall.toZonedDateTime(zone, { disambiguation: 'compatible' });
    if (!zoned.toPlainDateTime().equals(wall)) return { zoned, wall, shift: 'gap' };
    const later = wall.toZonedDateTime(zone, { disambiguation: 'later' });
    return { zoned, wall, shift: later.equals(zoned) ? 'none' : 'repeated' };
  }
}

/** The times of day of the line, in seconds from midnight, sorted. */
function timesOf(cron: CronExpression): number[] {
  const times: number[] = [];
  for (const hour of cron.field('hour').values) {
    for (const minute of cron.field('minute').values) {
      for (const second of cron.field('second').values) {
        times.push(hour * 3600 + minute * 60 + second);
      }
    }
  }
  return times;
}
