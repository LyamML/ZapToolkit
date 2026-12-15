import { CronExpression } from './CronExpression';
import { CronSchedule } from './CronSchedule';

const schedule = new CronSchedule(Temporal);

function cron(text: string): CronExpression {
  const result = CronExpression.parse(text);
  if (!result.ok) throw new Error(text);
  return result.value;
}

function runs(text: string, from: string, zone: string, count = 5): string[] {
  return schedule
    .next(cron(text), { from: Temporal.Instant.from(from), zone, count })
    .runs.map((run) => run.zoned.toString({ timeZoneName: 'never' }));
}

describe('CronSchedule.next', () => {
  it('lists the next runs after a moment, in a time zone', () => {
    expect(runs('30 8 * * 1-5', '2026-12-15T10:00:00Z', 'Europe/Paris', 4)).toEqual([
      '2026-12-16T08:30:00+01:00',
      '2026-12-17T08:30:00+01:00',
      '2026-12-18T08:30:00+01:00',
      '2026-12-21T08:30:00+01:00',
    ]);
  });

  it('starts strictly after the moment given', () => {
    expect(runs('*/15 * * * *', '2026-12-15T10:15:00Z', 'UTC', 2)).toEqual([
      '2026-12-15T10:30:00+00:00',
      '2026-12-15T10:45:00+00:00',
    ]);
  });

  it('counts the seconds of a six-field line', () => {
    expect(runs('*/20 * * * * *', '2026-12-15T10:00:05Z', 'UTC', 3)).toEqual([
      '2026-12-15T10:00:20+00:00',
      '2026-12-15T10:00:40+00:00',
      '2026-12-15T10:01:00+00:00',
    ]);
  });

  it('reads the wall clock of the zone, not of UTC', () => {
    expect(runs('0 0 * * *', '2026-12-15T10:00:00Z', 'America/New_York', 1)).toEqual([
      '2026-12-16T00:00:00-05:00',
    ]);
  });

  it('finds rare days, such as 29 February', () => {
    expect(runs('0 12 29 2 *', '2026-12-15T10:00:00Z', 'UTC', 2)).toEqual([
      '2028-02-29T12:00:00+00:00',
      '2032-02-29T12:00:00+00:00',
    ]);
  });

  it('says when a line never runs', () => {
    const result = schedule.next(cron('0 0 30 2 *'), {
      from: Temporal.Instant.from('2026-12-15T10:00:00Z'),
      zone: 'UTC',
      count: 5,
    });
    expect(result.runs).toEqual([]);
    expect(result.complete).toBe(false);
  });

  it('lists nothing when asked for no run', () => {
    expect(runs('* * * * *', '2026-12-15T10:00:00Z', 'UTC', 0)).toEqual([]);
  });

  it('has no run for @reboot', () => {
    const result = schedule.next(cron('@reboot'), {
      from: Temporal.Instant.from('2026-12-15T10:00:00Z'),
      zone: 'UTC',
      count: 5,
    });
    expect(result.runs).toEqual([]);
  });

  it('marks a time skipped by the change to summer time, and moves it after the change', () => {
    const result = schedule.next(cron('30 2 * * *'), {
      from: Temporal.Instant.from('2026-03-28T12:00:00Z'),
      zone: 'Europe/Paris',
      count: 2,
    });
    expect(
      result.runs.map((run) => [run.zoned.toString({ timeZoneName: 'never' }), run.shift]),
    ).toEqual([
      ['2026-03-29T03:30:00+02:00', 'gap'],
      ['2026-03-30T02:30:00+02:00', 'none'],
    ]);
    expect(result.runs[0]?.wall.toString()).toBe('2026-03-29T02:30:00');
  });

  it('does not list twice a run that a skipped hour moves onto another', () => {
    expect(runs('0,30 2,3 * * *', '2026-03-29T00:30:00Z', 'Europe/Paris', 3)).toEqual([
      '2026-03-29T03:00:00+02:00',
      '2026-03-29T03:30:00+02:00',
      '2026-03-30T02:00:00+02:00',
    ]);
  });

  it('marks a time that happens twice when clocks go back, and takes the first', () => {
    const result = schedule.next(cron('30 2 * * *'), {
      from: Temporal.Instant.from('2026-10-24T12:00:00Z'),
      zone: 'Europe/Paris',
      count: 2,
    });
    expect(
      result.runs.map((run) => [run.zoned.toString({ timeZoneName: 'never' }), run.shift]),
    ).toEqual([
      ['2026-10-25T02:30:00+02:00', 'repeated'],
      ['2026-10-26T02:30:00+01:00', 'none'],
    ]);
  });

  it('lists every second quickly, even from late in the day', () => {
    const started = performance.now();
    const list = runs('* * * * * *', '2026-12-15T23:59:58Z', 'UTC', 3);
    expect(list).toEqual([
      '2026-12-15T23:59:59+00:00',
      '2026-12-16T00:00:00+00:00',
      '2026-12-16T00:00:01+00:00',
    ]);
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
