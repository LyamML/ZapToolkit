import { describe, expect, it } from 'vitest';

import { READING_WPM, SPEAKING_WPM, checkLimit, secondsAt } from './Pace';

describe('secondsAt', () => {
  it('turns a word count and a pace into seconds, rounded', () => {
    expect(secondsAt(230, READING_WPM)).toBe(60);
    expect(secondsAt(150, SPEAKING_WPM)).toBe(60);
    expect(secondsAt(100, 200)).toBe(30);
    expect(secondsAt(1, 230)).toBe(0);
    expect(secondsAt(0, 230)).toBe(0);
  });

  it('refuses a pace that is not a positive number', () => {
    expect(() => secondsAt(10, 0)).toThrow(RangeError);
    expect(() => secondsAt(10, Number.NaN)).toThrow(RangeError);
  });
});

describe('checkLimit', () => {
  it('says how much is left while under the limit', () => {
    expect(checkLimit(100, 280)).toEqual({ used: 100, limit: 280, remaining: 180, state: 'ok' });
  });

  it('warns near the limit, from 90 %', () => {
    expect(checkLimit(252, 280).state).toBe('near');
    expect(checkLimit(251, 280).state).toBe('ok');
  });

  it('is full, not over, exactly at the limit', () => {
    expect(checkLimit(280, 280)).toMatchObject({ remaining: 0, state: 'near' });
  });

  it('says how many are over', () => {
    expect(checkLimit(300, 280)).toEqual({ used: 300, limit: 280, remaining: -20, state: 'over' });
  });

  it('refuses a limit that is not a positive whole number', () => {
    expect(() => checkLimit(1, 0)).toThrow(RangeError);
    expect(() => checkLimit(1, 2.5)).toThrow(RangeError);
  });
});
