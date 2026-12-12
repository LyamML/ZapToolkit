import {
  AMBIGUOUS,
  CharacterSet,
  DEFAULT_SYMBOLS,
  MAX_CUSTOM_CHARACTERS,
  cleanCharacters,
  isPrintableAscii,
  kindOf,
} from './CharacterSet';

describe('CharacterSet', () => {
  it('has 26 + 26 + 10 letters and digits and 25 default symbols', () => {
    expect(CharacterSet.of('lower').size()).toBe(26);
    expect(CharacterSet.of('upper').chars.join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    expect(CharacterSet.of('digit').chars.join('')).toBe('0123456789');
    expect(CharacterSet.of('symbol').size()).toBe(25);
    expect(DEFAULT_SYMBOLS).toHaveLength(25);
  });

  it('keeps only the symbols of a custom list', () => {
    expect(CharacterSet.of('symbol', '@#@ab1').chars).toEqual(['@', '#']);
    // HTML is just characters here: < > / are symbols, the letters are not.
    expect(CharacterSet.of('symbol', '<script>').chars).toEqual(['<', '>']);
  });

  it('removes characters', () => {
    expect(CharacterSet.of('digit').without(new Set(AMBIGUOUS)).chars.join('')).toBe('23456789');
  });
});

describe('cleanCharacters', () => {
  it('keeps printable ASCII, once each, in order', () => {
    expect(cleanCharacters('a\u200bb\nc a é😀~')).toBe('abc~');
  });

  it('stops at 64 characters', () => {
    const printable = Array.from({ length: 94 }, (_, i) => String.fromCharCode(0x21 + i)).join('');
    expect(cleanCharacters(printable)).toHaveLength(MAX_CUSTOM_CHARACTERS);
  });

  it('knows printable ASCII and kinds', () => {
    expect(isPrintableAscii(' ')).toBe(false);
    expect(isPrintableAscii('~')).toBe(true);
    expect(isPrintableAscii('ab')).toBe(false);
    expect([kindOf('q'), kindOf('Q'), kindOf('7'), kindOf('%')]).toEqual([
      'lower',
      'upper',
      'digit',
      'symbol',
    ]);
  });
});
