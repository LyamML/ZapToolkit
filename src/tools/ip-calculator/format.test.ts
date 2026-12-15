import { formatCount, formatSize, powerOfTwo } from './format';

describe('IP counts', () => {
  it('groups the digits as the language does', () => {
    expect(formatCount(65536n, 'en')).toBe('65,536');
    expect(formatCount(254, 'fr')).toBe('254');
    expect(formatCount(65536n, 'fr')).toBe('65 536');
  });

  it('writes a large size with its power of two', () => {
    expect(powerOfTwo(128)).toBe('2¹²⁸');
    expect(formatSize(8, 'en')).toBe('256');
    expect(formatSize(64, 'en')).toBe('18,446,744,073,709,551,616 (2⁶⁴)');
  });
});
