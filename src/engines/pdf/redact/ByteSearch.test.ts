import { foldQuery } from '../../shared/TextFold';
import { containsBytes, findNeedles, hexStrings, needleOf, syntaxStrings } from './ByteSearch';

const latin1 = (text: string): Uint8Array =>
  Uint8Array.from(Array.from(text, (char) => char.charCodeAt(0)));
const ascii = (text: string): Uint8Array => new TextEncoder().encode(text);

function utf16(text: string, bom = false): Uint8Array {
  const out: number[] = bom ? [0xfe, 0xff] : [];
  for (const char of text) {
    const unit = char.charCodeAt(0);
    out.push(unit >> 8, unit & 0xff);
  }
  return Uint8Array.from(out);
}

function found(bytes: Uint8Array, text: string): boolean {
  return findNeedles(bytes, [needleOf(foldQuery(text))]).size === 1;
}

describe('ByteSearch', () => {
  it('finds a text written one byte per character, case and accents ignored', () => {
    expect(found(latin1('xx HÉLÈNE yy'), 'Helene')).toBe(true);
    expect(found(latin1('(Moreau) Tj'), 'moreau')).toBe(true);
    expect(found(latin1('Moraeu'), 'moreau')).toBe(false);
  });

  it('finds Windows-1252 and PDFDocEncoding characters', () => {
    // 0x9c is "œ" in Windows-1252; 0x84 is an em dash in PDFDocEncoding.
    expect(found(Uint8Array.of(0x9c, 0x75), 'œu')).toBe(true);
    expect(found(Uint8Array.of(0x61, 0x84, 0x62), 'a—b')).toBe(true);
  });

  it('finds UTF-16BE with or without a byte order mark, at any alignment', () => {
    expect(found(utf16('Moreau', true), 'moreau')).toBe(true);
    expect(found(Uint8Array.from([0x41, ...utf16('Hélène')]), 'helene')).toBe(true);
  });

  it('finds a text inside a hexadecimal string, spaces between digits allowed', () => {
    expect(found(ascii('<4d 6F72 6561 75> Tj'), 'moreau')).toBe(true);
    expect(found(ascii('<FEFF004D006F0072006500610075> Tj'), 'moreau')).toBe(true);
  });

  it('skips dictionaries and broken hexadecimal strings', () => {
    expect(hexStrings(ascii('<< /A <4142> >>'))).toEqual([Uint8Array.of(0x41, 0x42)]);
    expect(hexStrings(ascii('<41 zz>'))).toEqual([]);
    expect(hexStrings(ascii('<4>'))).toEqual([]);
  });

  it('reports each needle once, and nothing in empty input', () => {
    const one = needleOf('moreau');
    const two = needleOf('dupont');
    expect([...findNeedles(ascii('Moreau Moreau dupont'), [one, two])]).toHaveLength(2);
    expect(findNeedles(new Uint8Array(0), [one]).size).toBe(0);
    expect(findNeedles(ascii('Moreau'), []).size).toBe(0);
  });

  it('does not run past the end of the bytes', () => {
    expect(found(ascii('More'), 'moreau')).toBe(false);
    expect(found(utf16('More'), 'moreau')).toBe(false);
  });

  it('finds raw byte sequences as they are', () => {
    expect(containsBytes(Uint8Array.of(1, 2, 3, 4), Uint8Array.of(2, 3))).toBe(true);
    expect(containsBytes(Uint8Array.of(1, 2, 3, 4), Uint8Array.of(3, 2))).toBe(false);
    expect(containsBytes(Uint8Array.of(1, 2), new Uint8Array(0))).toBe(false);
  });

  describe('syntaxStrings', () => {
    it('gives the strings and comments of the file syntax, not its numbers', () => {
      const pieces = syntaxStrings(
        ascii('%PDF-1.7\n1 0 obj << /Title (Jean \\(Moreau\\)) /Size 1654 >> endobj'),
      ).map((piece) => new TextDecoder('latin1').decode(piece));
      expect(pieces).toEqual(['PDF-1.7', 'Jean (Moreau)']);
    });

    it('decodes the escapes of literal strings', () => {
      const [piece] = syntaxStrings(ascii('(a\\101\\n\\\\b\\\nc\\x) '));
      expect(Array.from(piece ?? [])).toEqual([0x61, 0x41, 0x0a, 0x5c, 0x62, 0x63, 0x78]);
    });

    it('keeps nested parentheses and decodes hexadecimal strings', () => {
      const pieces = syntaxStrings(ascii('(a(b)c) <4142>'));
      expect(pieces.map((piece) => Array.from(piece))).toEqual([
        [0x61, 0x28, 0x62, 0x29, 0x63],
        [0x41, 0x42],
      ]);
    });

    it('skips the bodies of streams, whatever they hold', () => {
      const file = ascii('<< /Length 9 >>\nstream\n(Moreau)\nendstream\n(after)');
      const pieces = syntaxStrings(file).map((piece) => new TextDecoder().decode(piece));
      expect(pieces).toEqual(['after']);
    });

    it('reads a stream left open to the end of the file as a stream', () => {
      expect(syntaxStrings(ascii('stream\r\n(Moreau)'))).toEqual([]);
    });

    it('keeps a string left open at the end of the file', () => {
      expect(syntaxStrings(ascii('(Moreau')).map((piece) => piece.length)).toEqual([6]);
    });
  });
});
