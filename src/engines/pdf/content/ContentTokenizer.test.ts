import type { ContentOperation } from './ContentOperand';
import { ContentSyntaxError, ContentTokenizer } from './ContentTokenizer';
import { ContentWriter, formatNumber } from './ContentWriter';

const encoder = new TextEncoder();

function parse(text: string): ContentOperation[] {
  return ContentTokenizer.parse(encoder.encode(text));
}

function bytesOf(text: string): number[] {
  return [...encoder.encode(text)];
}

describe('ContentTokenizer', () => {
  it('reads operators with their operands, in order', () => {
    const operations = parse('BT /F1 12 Tf 72 700 Td (Hello) Tj ET');
    expect(operations.map((operation) => operation.operator)).toEqual([
      'BT',
      'Tf',
      'Td',
      'Tj',
      'ET',
    ]);
    expect(operations[1]?.operands).toEqual([
      { kind: 'name', value: 'F1' },
      { kind: 'number', value: 12, raw: '12' },
    ]);
    expect(operations[3]?.operands[0]).toEqual({
      kind: 'string',
      bytes: Uint8Array.from(bytesOf('Hello')),
      hex: false,
    });
  });

  it('reads TJ arrays with numbers and strings', () => {
    const [operation] = parse('[(A) -120 <0042> 3.5] TJ');
    const array = operation?.operands[0];
    expect(array?.kind).toBe('array');
    if (array?.kind === 'array') {
      expect(array.items.map((item) => item.kind)).toEqual([
        'string',
        'number',
        'string',
        'number',
      ]);
      expect(array.items[2]).toEqual({
        kind: 'string',
        bytes: Uint8Array.from([0, 0x42]),
        hex: true,
      });
    }
  });

  it('decodes escapes of literal strings', () => {
    const [operation] = parse('(a\\(b\\)\\\\c\\n\\101\\7(x)\\\r\nz\\q) Tj');
    const operand = operation?.operands[0];
    expect(operand?.kind === 'string' && [...operand.bytes]).toEqual([
      ...bytesOf('a(b)\\c\nA'),
      7,
      ...bytesOf('(x)zq'),
    ]);
  });

  it('decodes hex strings, with spaces and an odd number of digits', () => {
    const [operation] = parse('<48 65 6c 6C 6> Tj');
    const operand = operation?.operands[0];
    expect(operand?.kind === 'string' && [...operand.bytes]).toEqual([
      0x48, 0x65, 0x6c, 0x6c, 0x60,
    ]);
  });

  it('reads names with #xx escapes, dictionaries, booleans and null', () => {
    const [operation] = parse(
      '/Span <</ActualText (x) /MCID 3 /On true /Off false /N null /A#20B 1>> BDC',
    );
    expect(operation?.operator).toBe('BDC');
    const dict = operation?.operands[1];
    expect(dict?.kind === 'dict' && dict.entries.map(([key]) => key)).toEqual([
      'ActualText',
      'MCID',
      'On',
      'Off',
      'N',
      'A B',
    ]);
    expect(dict?.kind === 'dict' && dict.entries[2]?.[1]).toEqual({ kind: 'bool', value: true });
    expect(dict?.kind === 'dict' && dict.entries[4]?.[1]).toEqual({ kind: 'null' });
  });

  it('skips comments', () => {
    expect(parse('% a comment\nq % another\rQ').map((operation) => operation.operator)).toEqual([
      'q',
      'Q',
    ]);
  });

  it('keeps the data of inline images', () => {
    const operations = parse('q BI /W 2 /H 1 /CS /G /BPC 8 /D [1 0] /IM false ID \u0001EI EI Q');
    expect(operations.map((operation) => operation.operator)).toEqual(['q', 'BI', 'Q']);
    expect([...(operations[1]?.inlineData ?? [])]).toEqual([1, 0x45, 0x49]);
    expect(operations[1]?.operands).toHaveLength(12);
  });

  it('reads malformed numbers as 0 and skips stray delimiters', () => {
    const operations = parse('--1 w ) Q');
    expect(operations[0]?.operands[0]).toEqual({ kind: 'number', value: 0, raw: '0' });
    expect(operations.at(-1)?.operator).toBe('Q');
  });

  it.each([
    ['an unterminated string', '(abc Tj'],
    ['an unterminated hex string', '<414 Tj'],
    ['an unclosed array', '[(a) TJ'],
    ['an unbalanced array', '] TJ'],
    ['an operator inside an array', '[(a) Tj]'],
    ['an inline image without EI', 'BI /W 1 ID abc'],
    ['an inline image without ID', 'BI /W 1'],
    ['a dictionary key that is not a name', '<<1 2>> BDC'],
    ['an unterminated array in an inline image', 'BI /D [1 0'],
  ])('refuses %s', (_label, text) => {
    expect(() => parse(text)).toThrow(ContentSyntaxError);
  });

  it('refuses arrays nested too deeply instead of recursing', () => {
    expect(() => parse(`${'['.repeat(40)}${']'.repeat(40)} TJ`)).toThrow(ContentSyntaxError);
  });
});

describe('ContentWriter', () => {
  it('writes back what it read', () => {
    const source =
      'q 1 0 0 1 10.5 -3 cm BT /F1 12 Tf [(A\\)) -120 <0042>] TJ (x\ny\r) Tj ET /P <</MCID 0 /On true /N null>> BDC EMC Q';
    const first = parse(source);
    const again = ContentTokenizer.parse(ContentWriter.write(first));
    expect(again).toEqual(first);
  });

  it('copies inline image data byte for byte', () => {
    const first = ContentTokenizer.parse(
      Uint8Array.from([...bytesOf('BI /W 1 /H 1 /D [1 0] ID '), 0xff, 0, ...bytesOf(' EI')]),
    );
    const again = ContentTokenizer.parse(ContentWriter.write(first));
    expect([...(again[0]?.inlineData ?? [])]).toEqual([0xff, 0]);
  });

  it('escapes names', () => {
    const written = new TextDecoder().decode(
      ContentWriter.write([{ operator: 'Do', operands: [{ kind: 'name', value: 'A B#(' }] }]),
    );
    expect(written).toBe('/A#20B#23#28 Do\n');
  });

  it.each([
    [1, '1'],
    [0.5, '0.5'],
    [-0, '0'],
    [1 / 3, '0.3333'],
    [1e-7, '0'],
    [Number.NaN, '0'],
    [12_345_678.9, '12345678.9'],
  ])('formats %d as %s', (value, text) => {
    expect(formatNumber(value)).toBe(text);
  });
});
