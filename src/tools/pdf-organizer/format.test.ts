import { formatFor, sourceLetter } from './format';

const NARROW_NBSP = String.fromCharCode(0x202f);

describe('organiser formats', () => {
  const en = formatFor('en');
  const fr = formatFor('fr');

  it('writes counts with the right word, by the rules of each language', () => {
    expect(en.plural(1, 'page', 'pages')).toBe('1 page');
    expect(en.plural(12, 'page', 'pages')).toBe('12 pages');
    expect(en.plural(0, 'page', 'pages')).toBe('0 pages');
    expect(fr.plural(1, 'page', 'pages')).toBe('1 page');
    expect(fr.plural(12, 'page', 'pages')).toBe('12 pages');
    expect(fr.plural(0, 'page', 'pages')).toBe('0 page');
  });

  it('groups thousands the way each language does', () => {
    expect(en.number(1000)).toBe('1,000');
    expect(fr.number(1000)).toBe(`1${NARROW_NBSP}000`);
  });

  it('writes sizes in kilobytes under a megabyte, in megabytes above', () => {
    expect(en.bytes(820 * 1024)).toBe('820 KB');
    expect(en.bytes(10)).toBe('1 KB');
    expect(en.bytes(1.4 * 1024 * 1024)).toBe('1.4 MB');
    expect(en.bytes(2 * 1024 * 1024)).toBe('2 MB');
    expect(fr.bytes(820 * 1024)).toBe('820 Ko');
    expect(fr.bytes(1.4 * 1024 * 1024)).toBe('1,4 Mo');
  });

  it('gives the same formatter for the same language', () => {
    expect(formatFor('fr')).toBe(fr);
  });

  it('names files A to Z, then AA', () => {
    expect(sourceLetter(0)).toBe('A');
    expect(sourceLetter(25)).toBe('Z');
    expect(sourceLetter(26)).toBe('AA');
    expect(sourceLetter(27)).toBe('AB');
  });
});
