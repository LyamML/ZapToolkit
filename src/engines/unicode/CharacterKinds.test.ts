import { KIND_INFO, KINDS, kindOf, markOf, type CharacterKind } from './CharacterKinds';

describe('kindOf', () => {
  it.each<[number, CharacterKind]>([
    [0x20, 'space'],
    [0x09, 'tab'],
    [0x0a, 'lf'],
    [0x0d, 'cr'],
    [0x85, 'next-line'],
    [0xa0, 'nbsp'],
    [0x202f, 'narrow-nbsp'],
    [0x2003, 'other-space'],
    [0x3000, 'other-space'],
    [0x200b, 'zero-width-space'],
    [0x200c, 'zero-width-non-joiner'],
    [0x200d, 'zero-width-joiner'],
    [0x2060, 'word-joiner'],
    [0x2062, 'invisible-math'],
    [0xfeff, 'bom'],
    [0xad, 'soft-hyphen'],
    [0x200e, 'bidi'],
    [0x202e, 'bidi'],
    [0x2067, 'bidi'],
    [0x061c, 'bidi'],
    [0x2028, 'line-separator'],
    [0x2029, 'paragraph-separator'],
    [0x00, 'control'],
    [0x1b, 'control'],
    [0x7f, 'control'],
    [0x9c, 'control'],
    [0xfe0f, 'variation-selector'],
    [0xe0100, 'variation-selector'],
    [0xe0041, 'tag'],
    [0x3164, 'blank'],
    [0x2800, 'blank'],
    [0x180e, 'blank'],
    [0x206a, 'format'],
    [0xfff9, 'format'],
  ])('tells U+%s as %s', (codePoint, kind) => {
    expect(kindOf(codePoint)).toBe(kind);
  });

  it('leaves visible characters alone, even the formatting marks that print', () => {
    for (const codePoint of [0x41, 0x31, 0xe9, 0x2014, 0x1f600, 0x0301, 0x0600, 0x06dd, 0x4e2d]) {
      expect(kindOf(codePoint)).toBeUndefined();
    }
  });
});

describe('markOf', () => {
  it('shows a space as a dot and a tab as an arrow', () => {
    expect(markOf(0x20)).toBe('·');
    expect(markOf(0x09)).toBe('→');
  });

  it('shows the others by the short name people know them by', () => {
    expect(markOf(0xa0)).toBe('NBSP');
    expect(markOf(0x202f)).toBe('NNBSP');
    expect(markOf(0x200b)).toBe('ZWSP');
    expect(markOf(0x200d)).toBe('ZWJ');
    expect(markOf(0xfeff)).toBe('BOM');
    expect(markOf(0xad)).toBe('SHY');
    expect(markOf(0x202e)).toBe('RLO');
    expect(markOf(0x200e)).toBe('LRM');
    expect(markOf(0x2069)).toBe('PDI');
    expect(markOf(0x0a)).toBe('LF');
    expect(markOf(0x0d)).toBe('CR');
    expect(markOf(0x00)).toBe('NUL');
    expect(markOf(0x1b)).toBe('ESC');
    expect(markOf(0x7f)).toBe('DEL');
    expect(markOf(0xfe0f)).toBe('VS16');
    expect(markOf(0xe0100)).toBe('VS17');
  });

  it('falls back on the code point for the ones without a short name', () => {
    expect(markOf(0x9c)).toBe('U+009C');
    expect(markOf(0xe0041)).toBe('TAG A');
    expect(markOf(0x2003)).toBe('U+2003');
  });
});

describe('KIND_INFO', () => {
  it('describes each kind, in the order they are listed', () => {
    expect(KINDS.length).toBe(Object.keys(KIND_INFO).length);
    expect(new Set(KINDS).size).toBe(KINDS.length);
  });

  it('breaks the line after the line breaks only', () => {
    const breaking = KINDS.filter((kind) => KIND_INFO[kind].breaksLine);
    expect(breaking).toEqual([
      'lf',
      'cr',
      'crlf',
      'next-line',
      'line-separator',
      'paragraph-separator',
    ]);
  });

  it('removes none of the spaces, tabs and line breaks, and all the characters that do not print', () => {
    const kept = KINDS.filter((kind) => !KIND_INFO[kind].invisible);
    expect(kept).toEqual([
      'space',
      'tab',
      'lf',
      'cr',
      'crlf',
      'next-line',
      'nbsp',
      'narrow-nbsp',
      'other-space',
      'line-separator',
      'paragraph-separator',
    ]);
  });
});
