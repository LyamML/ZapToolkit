import { CronExpression, type CronProblem } from './CronExpression';

function parsed(text: string): CronExpression {
  const result = CronExpression.parse(text);
  if (!result.ok) throw new Error(`${text}: ${result.problem.code}`);
  return result.value;
}

describe('CronExpression.parse', () => {
  it('reads the five fields of a standard line into their values', () => {
    const cron = parsed('30 8 * * 1-5');
    expect(cron.field('minute').values).toEqual([30]);
    expect(cron.field('hour').values).toEqual([8]);
    expect(cron.field('dayOfMonth').values).toHaveLength(31);
    expect(cron.field('month').values).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(cron.field('dayOfWeek').values).toEqual([1, 2, 3, 4, 5]);
    expect(cron.hasSeconds).toBe(false);
  });
});

describe('CronExpression fields', () => {
  it.each([
    ['*/15', [0, 15, 30, 45]],
    ['5/20', [5, 25, 45]],
    ['10-20/5', [10, 15, 20]],
    ['1,2,3', [1, 2, 3]],
    ['50-52,0', [0, 50, 51, 52]],
  ])('reads the minutes %s', (minutes, values) => {
    expect(parsed(`${minutes} * * * *`).field('minute').values).toEqual(values);
  });

  it('reads month and day names in any case, in ranges and steps too', () => {
    const cron = parsed('0 0 * jan,Mar-MAY sun,wed-fri');
    expect(cron.field('month').values).toEqual([1, 3, 4, 5]);
    expect(cron.field('dayOfWeek').values).toEqual([0, 3, 4, 5]);
    expect(parsed('0 0 * * MON-FRI/2').field('dayOfWeek').values).toEqual([1, 3, 5]);
  });

  it('takes 7 for Sunday, as 0', () => {
    expect(parsed('0 0 * * 7').field('dayOfWeek').values).toEqual([0]);
    expect(parsed('0 0 * * 5-7').field('dayOfWeek').values).toEqual([0, 5, 6]);
  });

  it('reads six fields with the seconds first', () => {
    const cron = parsed('*/10 0 9 * * *');
    expect(cron.hasSeconds).toBe(true);
    expect(cron.field('second').values).toEqual([0, 10, 20, 30, 40, 50]);
    expect(cron.field('hour').values).toEqual([9]);
    expect(parsed('0 9 * * *').field('second').values).toEqual([0]);
  });

  it('collapses spaces and tabs between fields', () => {
    expect(parsed('  0\t9   *  * * ').fieldTexts).toEqual(['0', '9', '*', '*', '*']);
  });
});

describe('CronExpression macros', () => {
  it.each([
    ['@yearly', '@yearly', '0 0 1 1 *'],
    ['@annually', '@yearly', '0 0 1 1 *'],
    ['@monthly', '@monthly', '0 0 1 * *'],
    ['@weekly', '@weekly', '0 0 * * 0'],
    ['@daily', '@daily', '0 0 * * *'],
    ['@midnight', '@daily', '0 0 * * *'],
    ['@HOURLY', '@hourly', '0 * * * *'],
  ])('reads %s as %s, that is %s', (text, macro, line) => {
    const cron = parsed(text);
    expect(cron.macro).toBe(macro);
    expect(cron.fieldTexts.join(' ')).toBe(line);
  });

  it('reads @reboot, which has no schedule', () => {
    const cron = parsed('@reboot');
    expect(cron.isReboot).toBe(true);
    expect(cron.fieldTexts).toEqual([]);
    expect(parsed('@daily').isReboot).toBe(false);
  });
});

describe('CronExpression problems', () => {
  function problemOf(text: string): CronProblem | undefined {
    const result = CronExpression.parse(text);
    return result.ok ? undefined : result.problem;
  }

  it.each<[string, Partial<CronProblem>]>([
    ['', { code: 'empty' }],
    ['* * * *', { code: 'too-few-fields', token: '4' }],
    ['0 0 0 * * * 2026', { code: 'year-field', token: '2026' }],
    ['0 0 0 * * * 2026 1', { code: 'too-many-fields', token: '8' }],
    ['@fortnightly', { code: 'unknown-macro', token: '@fortnightly' }],
    ['60 * * * *', { code: 'out-of-range', field: 'minute', index: 0, token: '60' }],
    ['0 24 * * *', { code: 'out-of-range', field: 'hour', index: 1, token: '24' }],
    ['0 0 0 * *', { code: 'out-of-range', field: 'dayOfMonth', token: '0' }],
    ['0 0 * 13 *', { code: 'out-of-range', field: 'month', token: '13' }],
    ['0 0 * * 8', { code: 'out-of-range', field: 'dayOfWeek', token: '8' }],
    ['0 0 * FOO *', { code: 'bad-token', field: 'month', token: 'FOO' }],
    ['0 0 * * MON-', { code: 'bad-token', field: 'dayOfWeek', token: 'MON-' }],
    ['0 0 * * 1-2-3', { code: 'bad-token', token: '1-2-3' }],
    ['*/0 * * * *', { code: 'bad-step', field: 'minute', token: '*/0' }],
    ['*/x * * * *', { code: 'bad-step', token: '*/x' }],
    ['*/5/2 * * * *', { code: 'bad-token', token: '*/5/2' }],
    ['0 22-2 * * *', { code: 'reversed-range', field: 'hour', token: '22-2' }],
    ['1,,2 * * * *', { code: 'bad-token', token: '1,,2' }],
    ['0 0 ?/2 * *', { code: 'bad-token', token: '?/2' }],
    ['0 L * * *', { code: 'bad-special', field: 'hour', token: 'L' }],
    ['0 0 * * L', { code: 'bad-special', field: 'dayOfWeek', token: 'L' }],
    ['0 0 * * 5#6', { code: 'bad-special', token: '5#6' }],
    ['0 0 * * 9#2', { code: 'out-of-range', token: '9#2' }],
    ['0 0 * * 9L', { code: 'out-of-range', token: '9L' }],
    ['0 0 L-31 * *', { code: 'out-of-range', token: 'L-31' }],
    ['0 0 32W * *', { code: 'out-of-range', token: '32W' }],
  ])('refuses %j', (text, problem) => {
    expect(problemOf(text)).toMatchObject(problem);
  });
});

describe('CronExpression days', () => {
  it.each([
    ['0 0 * * *', 'any'],
    ['0 0 1 * *', 'day-of-month'],
    ['0 0 * * 1', 'day-of-week'],
    ['0 0 1 * 1', 'or'],
    ['0 0 */2 * 1', 'and'],
    ['0 0 ? * MON', 'day-of-week'],
    ['0 0 L * ?', 'day-of-month'],
  ])('combines the day fields of %s as %s', (text, rule) => {
    expect(parsed(text).dayRule).toBe(rule);
  });

  it('runs on a day that matches either day field when both are set', () => {
    const cron = parsed('0 0 13 * FRI');
    expect(cron.runsOn(2026, 1, 13)).toBe(true); // a Tuesday
    expect(cron.runsOn(2026, 1, 16)).toBe(true); // a Friday
    expect(cron.runsOn(2026, 1, 14)).toBe(false);
  });

  it('runs only on days that match both when one field starts with *', () => {
    const cron = parsed('0 0 */2 * MON');
    expect(cron.runsOn(2026, 1, 5)).toBe(true); // Monday the 5th
    expect(cron.runsOn(2026, 1, 12)).toBe(false); // Monday the 12th
    expect(cron.runsOn(2026, 1, 7)).toBe(false); // Wednesday the 7th
  });

  it('keeps to its months', () => {
    expect(parsed('0 0 * FEB *').runsOn(2026, 2, 3)).toBe(true);
    expect(parsed('0 0 * FEB *').runsOn(2026, 3, 3)).toBe(false);
  });

  it('reads the last day of the month, and days before it', () => {
    expect(parsed('0 0 L * *').runsOn(2028, 2, 29)).toBe(true);
    expect(parsed('0 0 L * *').runsOn(2026, 2, 28)).toBe(true);
    expect(parsed('0 0 L * *').runsOn(2026, 4, 30)).toBe(true);
    expect(parsed('0 0 L * *').runsOn(2026, 4, 29)).toBe(false);
    expect(parsed('0 0 L-2 * *').runsOn(2026, 1, 29)).toBe(true);
  });

  it('reads the last weekday of the month', () => {
    const cron = parsed('0 0 LW * *');
    expect(cron.runsOn(2026, 1, 30)).toBe(true); // Friday, the 31st is a Saturday
    expect(cron.runsOn(2026, 1, 31)).toBe(false);
    expect(cron.runsOn(2026, 3, 31)).toBe(true); // a Tuesday
  });

  it('reads the weekday nearest a day, within the month', () => {
    const cron = parsed('0 0 15W * *');
    expect(cron.runsOn(2026, 2, 16)).toBe(true); // the 15th is a Sunday
    expect(cron.runsOn(2026, 8, 14)).toBe(true); // the 15th is a Saturday
    expect(cron.runsOn(2026, 3, 16)).toBe(true); // the 15th is a Sunday
    expect(cron.runsOn(2026, 3, 15)).toBe(false);
    expect(parsed('0 0 1W * *').runsOn(2026, 8, 3)).toBe(true); // the 1st is a Saturday: Monday
    expect(parsed('0 0 31W * *').runsOn(2026, 5, 29)).toBe(true); // the 31st is a Sunday: Friday
    expect(parsed('0 0 31W * *').runsOn(2026, 4, 30)).toBe(true); // 30 days: the 30th, a Thursday
  });

  it('reads the nth and the last weekday of a month', () => {
    expect(parsed('0 0 ? * FRI#2').runsOn(2026, 1, 9)).toBe(true);
    expect(parsed('0 0 ? * 5#2').runsOn(2026, 1, 16)).toBe(false);
    expect(parsed('0 0 ? * 5L').runsOn(2026, 1, 30)).toBe(true);
    expect(parsed('0 0 ? * 5L').runsOn(2026, 1, 23)).toBe(false);
    expect(parsed('0 0 ? * 7L').runsOn(2026, 1, 25)).toBe(true); // Sunday as 7
  });
});

describe('CronExpression from a crontab line', () => {
  it('sets apart the command that follows the schedule', () => {
    const cron = parsed('30 8 * * 1-5 /usr/local/bin/backup.sh --all');
    expect(cron.fieldTexts).toEqual(['30', '8', '*', '*', '1-5']);
    expect(cron.command).toBe('/usr/local/bin/backup.sh --all');
    expect(parsed('@daily echo hello').command).toBe('echo hello');
    expect(parsed('@daily echo hello').macro).toBe('@daily');
    expect(parsed('0 0 * * * ls').command).toBe('ls');
  });

  it('keeps the seconds of a six-field line followed by a command', () => {
    const cron = parsed('0 30 8 * * * run-it');
    expect(cron.hasSeconds).toBe(true);
    expect(cron.command).toBe('run-it');
  });

  it('has no command when there is none', () => {
    expect(parsed('0 9 * * *').command).toBeUndefined();
    expect(parsed('0 0 9 * * MON').command).toBeUndefined();
  });
});
