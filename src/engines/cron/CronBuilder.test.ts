import { choiceOf, withField, writeChoice } from './CronBuilder';
import { CronExpression } from './CronExpression';

function cron(text: string): CronExpression {
  const result = CronExpression.parse(text);
  if (!result.ok) throw new Error(text);
  return result.value;
}

describe('CronBuilder', () => {
  it('writes each kind of choice', () => {
    expect(writeChoice({ kind: 'every' })).toBe('*');
    expect(writeChoice({ kind: 'step', step: 15 })).toBe('*/15');
    expect(writeChoice({ kind: 'values', values: [5, 1, 2, 3, 9, 10] })).toBe('1-3,5,9,10');
    expect(writeChoice({ kind: 'values', values: [] })).toBe('*');
    expect(writeChoice({ kind: 'custom', source: 'L' })).toBe('L');
  });

  it('reads the choice a field was written with', () => {
    const line = cron('*/5 9-17 1,15 * MON-FRI');
    expect(choiceOf(line.field('minute'))).toEqual({ kind: 'step', step: 5 });
    expect(choiceOf(line.field('hour'))).toEqual({
      kind: 'values',
      values: [9, 10, 11, 12, 13, 14, 15, 16, 17],
    });
    expect(choiceOf(line.field('dayOfMonth'))).toEqual({ kind: 'values', values: [1, 15] });
    expect(choiceOf(line.field('month'))).toEqual({ kind: 'every' });
    expect(choiceOf(line.field('dayOfWeek'))).toEqual({ kind: 'values', values: [1, 2, 3, 4, 5] });
    expect(choiceOf(cron('0 0 L * ?').field('dayOfMonth'))).toEqual({
      kind: 'custom',
      source: 'L',
    });
    expect(choiceOf(cron('5/15 * * * *').field('minute'))).toEqual({
      kind: 'custom',
      source: '5/15',
    });
  });

  it('changes one field of a line and keeps the others as written', () => {
    expect(withField(cron('30 8 * * MON-FRI'), 'hour', { kind: 'values', values: [9] })).toBe(
      '30 9 * * MON-FRI',
    );
    expect(withField(cron('0 30 8 * * *'), 'dayOfWeek', { kind: 'values', values: [6, 0] })).toBe(
      '0 30 8 * * 0,6',
    );
  });

  it('keeps the command of a crontab line', () => {
    expect(withField(cron('@daily backup.sh'), 'hour', { kind: 'values', values: [3] })).toBe(
      '0 3 * * * backup.sh',
    );
  });

  it('writes out a macro before changing it', () => {
    expect(withField(cron('@daily'), 'minute', { kind: 'step', step: 10 })).toBe('*/10 0 * * *');
  });

  it('starts from every minute without a line', () => {
    expect(withField(undefined, 'hour', { kind: 'values', values: [8] })).toBe('* 8 * * *');
    expect(withField(cron('@reboot'), 'minute', { kind: 'values', values: [0] })).toBe('0 * * * *');
  });
});
