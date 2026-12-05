import { formatBytes, plural, sourceLetter } from './format';

describe('organiser formats', () => {
  it('writes counts with the right word', () => {
    expect(plural(1, 'page', 'pages')).toBe('1 page');
    expect(plural(12, 'page', 'pages')).toBe('12 pages');
    expect(plural(0, 'page', 'pages')).toBe('0 page');
  });

  it('writes sizes in kilobytes under a megabyte, in megabytes above', () => {
    expect(formatBytes(820 * 1024)).toBe('820 Ko');
    expect(formatBytes(10)).toBe('1 Ko');
    expect(formatBytes(1.4 * 1024 * 1024)).toBe('1,4 Mo');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2 Mo');
  });

  it('names files A to Z, then AA', () => {
    expect(sourceLetter(0)).toBe('A');
    expect(sourceLetter(25)).toBe('Z');
    expect(sourceLetter(26)).toBe('AA');
    expect(sourceLetter(27)).toBe('AB');
  });
});
