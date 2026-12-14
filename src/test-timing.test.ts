import { timeFactor, timeLimit, TIME_FACTOR } from './test-timing';

describe('test timing', () => {
  it('reads ZAP_TIME_FACTOR, 3 when it is missing or not a factor', () => {
    expect(timeFactor(undefined)).toBe(3);
    expect(timeFactor('')).toBe(3);
    expect(timeFactor('fast')).toBe(3);
    expect(timeFactor('0.5')).toBe(3);
    expect(timeFactor('1')).toBe(1);
    expect(timeFactor('4.5')).toBe(4.5);
  });

  it('widens a limit by the factor of the run', () => {
    expect(timeLimit(100)).toBe(100 * TIME_FACTOR);
  });
});
