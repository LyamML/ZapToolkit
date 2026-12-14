import { formatBits, formatCount, formatTime } from './format';

describe('unique ID formats', () => {
  it('writes counts in words up to the trillions, then in powers of ten', () => {
    expect(formatCount(9291, 'en')).toBe('9.3 thousand');
    expect(formatCount(2.7e9, 'fr')).toBe('2,7 milliards');
    expect(formatCount(3.26e17, 'en')).toBe('3.3 × 10¹⁷');
    expect(formatCount(3.26e17, 'fr')).toBe('3,3 × 10¹⁷');
    expect(formatCount(9.97e20, 'en')).toBe('10²¹');
  });

  it('keeps one decimal of bits when they are not whole', () => {
    expect(formatBits(122, 'en')).toBe('122');
    expect(formatBits(26.575, 'fr')).toBe('26,6');
  });

  it('writes the time to the millisecond', () => {
    expect(formatTime(Date.UTC(2026, 11, 14, 9, 30, 5, 42), 'en')).toMatch(/2026.*\.042/);
  });
});
