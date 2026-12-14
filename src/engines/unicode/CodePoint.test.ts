import { categoryOf, formatCodePoint, utf16Units, utf8Bytes, utf8Length } from './CodePoint';

describe('formatCodePoint', () => {
  it('writes at least four hex digits, in capitals', () => {
    expect(formatCodePoint(0x41)).toBe('U+0041');
    expect(formatCodePoint(0x20ac)).toBe('U+20AC');
    expect(formatCodePoint(0x1f600)).toBe('U+1F600');
    expect(formatCodePoint(0x10ffff)).toBe('U+10FFFF');
  });
});

describe('utf8Bytes', () => {
  it('gives one to four bytes', () => {
    expect(utf8Bytes(0x41)).toEqual([0x41]);
    expect(utf8Bytes(0xe9)).toEqual([0xc3, 0xa9]);
    expect(utf8Bytes(0x20ac)).toEqual([0xe2, 0x82, 0xac]);
    expect(utf8Bytes(0x1f600)).toEqual([0xf0, 0x9f, 0x98, 0x80]);
  });

  it('writes a lone surrogate as the replacement character, as a browser does', () => {
    expect(utf8Bytes(0xd800)).toEqual([0xef, 0xbf, 0xbd]);
  });

  it('has the length of the bytes', () => {
    for (const codePoint of [0x0, 0x7f, 0x80, 0x7ff, 0x800, 0xffff, 0xd800, 0x10000, 0x10ffff]) {
      expect(utf8Length(codePoint)).toBe(utf8Bytes(codePoint).length);
    }
  });
});

describe('utf16Units', () => {
  it('gives one unit under U+10000 and a surrogate pair above', () => {
    expect(utf16Units(0x41)).toEqual([0x41]);
    expect(utf16Units(0xd800)).toEqual([0xd800]);
    expect(utf16Units(0x1f600)).toEqual([0xd83d, 0xde00]);
  });
});

describe('categoryOf', () => {
  it('gives the two-letter general category', () => {
    expect(categoryOf(0x41)).toBe('Lu');
    expect(categoryOf(0x61)).toBe('Ll');
    expect(categoryOf(0x31)).toBe('Nd');
    expect(categoryOf(0x20)).toBe('Zs');
    expect(categoryOf(0x0a)).toBe('Cc');
    expect(categoryOf(0x200b)).toBe('Cf');
    expect(categoryOf(0x0301)).toBe('Mn');
    expect(categoryOf(0x2014)).toBe('Pd');
    expect(categoryOf(0x20ac)).toBe('Sc');
    expect(categoryOf(0x1f600)).toBe('So');
    expect(categoryOf(0x2028)).toBe('Zl');
    expect(categoryOf(0x2029)).toBe('Zp');
  });

  it('tells surrogates, private use and unassigned code points', () => {
    expect(categoryOf(0xd800)).toBe('Cs');
    expect(categoryOf(0xe000)).toBe('Co');
    expect(categoryOf(0x0378)).toBe('Cn');
  });
});
