import { timeLimit } from '../../test-timing';
import { TextInspector } from './TextInspector';

const inspector = new TextInspector();
const FAMILY = '\u{1f468}\u200d\u{1f469}\u200d\u{1f467}';

describe('lengths', () => {
  it('counts graphemes, code points, UTF-16 units and UTF-8 bytes', () => {
    expect(inspector.inspect('a\u00e9\u{1f600}').lengths).toEqual({
      graphemes: 3,
      codePoints: 3,
      utf16Units: 4,
      utf8Bytes: 7,
    });
  });

  it('counts an emoji family as one character made of five code points', () => {
    expect(inspector.inspect(FAMILY).lengths).toEqual({
      graphemes: 1,
      codePoints: 5,
      utf16Units: 8,
      utf8Bytes: 18,
    });
  });

  it('counts a decomposed é as one character of two code points', () => {
    const { lengths } = inspector.inspect('e\u0301');
    expect([lengths.graphemes, lengths.codePoints, lengths.utf8Bytes]).toEqual([1, 2, 3]);
  });

  it('has nothing to count in an empty text', () => {
    expect(inspector.inspect('').lengths).toEqual({
      graphemes: 0,
      codePoints: 0,
      utf16Units: 0,
      utf8Bytes: 0,
    });
  });

  it('agrees with TextEncoder on the bytes, lone surrogates included', () => {
    const text = 'x\ud800y\u{1f600}\u20ac\u00e9';
    expect(inspector.inspect(text).lengths.utf8Bytes).toBe(new TextEncoder().encode(text).length);
  });
});

describe('kinds', () => {
  it('counts each kind of space, break and invisible character', () => {
    const text = 'a b\u00a0c\u202fd\u200be\u200bf\tg\r\nh\ri\nj\u00ad\ufeffk\u202el';
    const counts = Object.fromEntries(
      inspector.inspect(text).kinds.map(({ kind, count }) => [kind, count]),
    );
    expect(counts).toEqual({
      space: 1,
      tab: 1,
      lf: 1,
      cr: 1,
      crlf: 1,
      nbsp: 1,
      'narrow-nbsp': 1,
      'zero-width-space': 2,
      'soft-hyphen': 1,
      bom: 1,
      bidi: 1,
    });
  });

  it('lists the kinds in the order of the catalogue, and none that is absent', () => {
    const kinds = inspector.inspect('\u200bx\ta ').kinds.map(({ kind }) => kind);
    expect(kinds).toEqual(['space', 'tab', 'zero-width-space']);
    expect(inspector.inspect('plain').kinds).toEqual([]);
  });
});

describe('rows', () => {
  it('describes a character: code point, name, category, bytes', () => {
    const [row] = inspector.inspect('\u00e9').rows(0, 10);
    expect(row).toMatchObject({
      index: 0,
      offset: 0,
      text: '\u00e9',
      utf8: [0xc3, 0xa9],
      utf16: [0xe9],
    });
    expect(row?.parts).toEqual([
      {
        codePoint: 0xe9,
        hex: 'U+00E9',
        character: '\u00e9',
        name: 'LATIN SMALL LETTER E WITH ACUTE',
        category: 'Ll',
        utf8: [0xc3, 0xa9],
        utf16: [0xe9],
      },
    ]);
  });

  it('lists every code point of a cluster, with the bytes of the whole', () => {
    const [row] = inspector.inspect('e\u0301').rows(0, 10);
    expect(row?.parts.map((part) => part.hex)).toEqual(['U+0065', 'U+0301']);
    expect(row?.utf8).toEqual([0x65, 0xcc, 0x81]);
    expect(row?.utf16).toEqual([0x65, 0x301]);
  });

  it('gives a page of rows, with the index of the cluster and its offset in the text', () => {
    const inspection = inspector.inspect('a\u{1f600}cdef');
    const rows = inspection.rows(1, 3);
    expect(rows.map((row) => [row.index, row.offset, row.text])).toEqual([
      [1, 1, '\u{1f600}'],
      [2, 3, 'c'],
      [3, 4, 'd'],
    ]);
    expect(inspection.rows(5, 10).map((row) => row.text)).toEqual(['f']);
    expect(inspection.rows(9, 10)).toEqual([]);
  });

  it('says nothing of the name of a character it does not know', () => {
    const [row] = inspector.inspect('\u0b95').rows(0, 1);
    expect(row?.parts[0]?.name).toBeUndefined();
    expect(row?.parts[0]?.category).toBe('Lo');
  });

  it('tells the kind of an invisible character, and a lookalike', () => {
    const rows = inspector.inspect('p\u0430y\u00a0').rows(0, 10);
    expect(rows[0]?.kind).toBeUndefined();
    expect(rows[1]?.lookalike).toMatchObject({ looksLike: 'a', script: 'Cyrillic' });
    expect(rows[3]?.kind).toBe('nbsp');
  });

  it('reads a CRLF as one cluster of the kind crlf', () => {
    const [row] = inspector.inspect('\r\n').rows(0, 1);
    expect(row?.kind).toBe('crlf');
    expect(row?.parts).toHaveLength(2);
  });
});

describe('visible', () => {
  it('shows spaces as dots and tabs as arrows, the text between kept as it is', () => {
    expect(inspector.inspect('a b\tc').visible(0, 5)).toEqual([
      { type: 'text', text: 'a' },
      { type: 'mark', mark: '·', kind: 'space', codePoint: 0x20 },
      { type: 'text', text: 'b' },
      { type: 'mark', mark: '→', kind: 'tab', codePoint: 0x09 },
      { type: 'text', text: '\tc' },
    ]);
  });

  it('shows a line break by its mark, then breaks the line', () => {
    expect(inspector.inspect('a\nb\r\nc\rd').visible(0, 8)).toEqual([
      { type: 'text', text: 'a' },
      { type: 'mark', mark: 'LF', kind: 'lf', codePoint: 0x0a },
      { type: 'text', text: '\nb' },
      { type: 'mark', mark: 'CRLF', kind: 'crlf', codePoint: 0x0d },
      { type: 'text', text: '\nc' },
      { type: 'mark', mark: 'CR', kind: 'cr', codePoint: 0x0d },
      { type: 'text', text: '\nd' },
    ]);
  });

  it('shows the invisible characters by their short name', () => {
    const segments = inspector.inspect('x\u200by\u00a0').visible(0, 4);
    expect(
      segments.filter((segment) => segment.type === 'mark').map((segment) => segment.mark),
    ).toEqual(['ZWSP', 'NBSP']);
  });

  it('shows a part of the text, and does not cut a surrogate pair or a CRLF', () => {
    const inspection = inspector.inspect('ab\u{1f600}c\r\nd');
    expect(inspection.visible(2, 3)).toEqual([{ type: 'text', text: '\u{1f600}' }]);
    expect(inspection.visible(3, 5)).toEqual([{ type: 'text', text: 'c' }]);
    const crlf = inspection.visible(5, 6).filter((segment) => segment.type === 'mark');
    expect(crlf).toEqual([{ type: 'mark', mark: 'CRLF', kind: 'crlf', codePoint: 0x0d }]);
  });
});

describe('a text of 1 MB', () => {
  const big =
    'Le caf\u00e9 \u00e0 c\u00f4t\u00e9, \u00ab\u00a0bonjour\u00a0\u00bb \u{1f600}\r\n'.repeat(
      Math.ceil(1_000_000 / 30),
    );

  it('is inspected in a second or so, and a page of rows is cheap', () => {
    const start = performance.now();
    const inspection = inspector.inspect(big);
    const rows = inspection.rows(500_000, 200);
    const segments = inspection.visible(1000, 11_000);
    const elapsed = performance.now() - start;
    expect(inspection.lengths.utf16Units).toBe(big.length);
    expect(rows).toHaveLength(200);
    expect(segments.length).toBeGreaterThan(100);
    expect(elapsed).toBeLessThan(timeLimit(1500));
  });
});
