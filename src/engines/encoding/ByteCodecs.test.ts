import { describe, expect, it } from 'vitest';

import { Base32Codec } from './Base32';
import { Base64Codec, parseDataUri } from './Base64';
import { separatorsOf, type CodecInput, type CodecResult } from './EncodingTypes';
import { binaryCodec, decimalCodec, hexCodec, octalCodec, readGroups } from './Radix';

const MAX = 50 * 1024 * 1024;
const text = (value: string): CodecInput => ({ kind: 'text', text: value });

function out(result: CodecResult): string {
  if (result.kind !== 'text') throw new Error(`Expected a text, got ${result.kind}`);
  return result.text;
}

function fault(result: CodecResult): unknown {
  if (result.kind !== 'fault') throw new Error(`Expected a fault, got ${result.kind}`);
  return result.fault;
}

/** RFC 4648 § 10. */
const VECTORS: readonly (readonly [string, string, string])[] = [
  ['', '', ''],
  ['f', 'Zg==', 'MY======'],
  ['fo', 'Zm8=', 'MZXQ===='],
  ['foo', 'Zm9v', 'MZXW6==='],
  ['foob', 'Zm9vYg==', 'MZXW6YQ='],
  ['fooba', 'Zm9vYmE=', 'MZXW6YTB'],
  ['foobar', 'Zm9vYmFy', 'MZXW6YTBOI======'],
];

/** Texts that are hard to carry: accents, emoji, combining marks, NUL, a BOM, a RTL mark. */
const HARD = [
  'Café crème à 2 € ✓',
  '😀👍🏽 family: 👨‍👩‍👧',
  'é ñ',
  'a\0b\0',
  '﻿start',
  'abc‮def',
  'line 1\r\nline 2\n',
  '',
];

const DEFAULT_BASE64 = { urlSafe: false, dataUri: false };

describe.each([
  ['written by Zap', false],
  ['the browser’s own', true],
])('Base64 (%s)', (_name, native) => {
  const codec = new Base64Codec(MAX, native);

  it('encodes and decodes the vectors of RFC 4648', () => {
    for (const [plain, base64] of VECTORS) {
      expect(out(codec.encode(text(plain), DEFAULT_BASE64))).toBe(base64);
      expect(out(codec.decode(base64, DEFAULT_BASE64, 'text'))).toBe(plain);
    }
  });

  it('writes base64url without padding', () => {
    const bytes = new Uint8Array([0xfb, 0xff, 0xbf]);
    const input: CodecInput = { kind: 'bytes', bytes, type: '' };
    expect(out(codec.encode(input, { urlSafe: true, dataUri: false }))).toBe('-_-_');
    expect(out(codec.encode(text('f'), { urlSafe: true, dataUri: false }))).toBe('Zg');
    expect(out(codec.encode(input, DEFAULT_BASE64))).toBe('+/+/');
  });

  it('round-trips hard texts', () => {
    for (const plain of HARD) {
      const encoded = out(codec.encode(text(plain), DEFAULT_BASE64));
      expect(out(codec.decode(encoded, DEFAULT_BASE64, 'text'))).toBe(plain);
    }
  });

  it('forgives spaces, line breaks, missing padding and the URL alphabet', () => {
    expect(out(codec.decode(' Q2Fm\nw6kg\r\nY3LDqG1l ', DEFAULT_BASE64, 'text'))).toBe(
      'Café crème',
    );
    expect(out(codec.decode('Zg', DEFAULT_BASE64, 'text'))).toBe('f');
    expect(out(codec.decode('Zm8', DEFAULT_BASE64, 'text'))).toBe('fo');
    const bytes = codec.decode('-_-_', DEFAULT_BASE64, 'file');
    expect(bytes.kind === 'file' && [...bytes.bytes]).toEqual([0xfb, 0xff, 0xbf]);
  });

  it('gives the place of a character out of the alphabet (E2)', () => {
    expect(fault(codec.decode('Q2Fmw6kgY3L$qG1l', DEFAULT_BASE64, 'text'))).toEqual({
      code: 'invalid-char',
      offset: 11,
      position: 12,
      char: '$',
    });
    expect(fault(codec.decode('😀Zg', DEFAULT_BASE64, 'text'))).toMatchObject({
      char: '😀',
      position: 1,
    });
  });

  it('refuses a padding before the end, and a last group of one character', () => {
    expect(fault(codec.decode('Zg==Zg==', DEFAULT_BASE64, 'text'))).toEqual({
      code: 'invalid-char',
      offset: 2,
      position: 3,
      char: '=',
    });
    expect(fault(codec.decode('Zm9vY', DEFAULT_BASE64, 'text'))).toEqual({
      code: 'missing-end',
      offset: 5,
      position: 6,
    });
  });

  it('shows bytes that are not UTF-8 in hexadecimal (E3)', () => {
    const result = codec.decode('//79', DEFAULT_BASE64, 'text');
    expect(result).toMatchObject({
      kind: 'not-utf8',
      byte: 1,
      hex: 'ff fe fd',
      detected: undefined,
    });
  });
});

describe('Base64 and data URIs', () => {
  const codec = new Base64Codec(MAX);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

  it('writes a data URI with the type it is given (A4)', () => {
    const input: CodecInput = { kind: 'bytes', bytes: png, type: 'image/png' };
    expect(out(codec.encode(input, { urlSafe: true, dataUri: true }))).toBe(
      'data:image/png;base64,iVBORw0KGgoAAAAN',
    );
    const unknown: CodecInput = { kind: 'bytes', bytes: new Uint8Array([1]), type: '' };
    expect(out(codec.encode(unknown, { urlSafe: false, dataUri: true }))).toBe(
      'data:application/octet-stream;base64,AQ==',
    );
  });

  it('reads the bytes after a data URI prefix (A5)', () => {
    const result = codec.decode('data:image/png;base64,iVBORw0KGgoAAAAN', DEFAULT_BASE64, 'file');
    expect(result).toMatchObject({ kind: 'file', notes: [] });
    expect(result.kind === 'file' && result.detected?.kind).toBe('png');
  });

  it('notes a prefix that announces another type (A5)', () => {
    const jpeg = 'data:image/png;base64,/9j/4AAQ';
    expect(codec.decode(jpeg, DEFAULT_BASE64, 'file')).toMatchObject({
      notes: [{ code: 'declared-type', declared: 'image/png', detected: 'image/jpeg' }],
    });
    expect(codec.decode('data:image/jpg;base64,/9j/4AAQ', DEFAULT_BASE64, 'file')).toMatchObject({
      notes: [],
    });
    // A type Zap knows, over bytes of no type it knows: noted all the same.
    expect(codec.decode('data:image/png;base64,AAECAw==', DEFAULT_BASE64, 'file')).toMatchObject({
      notes: [{ code: 'declared-type', declared: 'image/png', detected: undefined }],
    });
    // A type Zap cannot check says nothing.
    expect(codec.decode('data:text/plain;base64,AAECAw==', DEFAULT_BASE64, 'file')).toMatchObject({
      notes: [],
    });
    expect(codec.decode('data:;base64,/9j/4AAQ', DEFAULT_BASE64, 'file')).toMatchObject({
      notes: [],
    });
  });

  it('places a fault in the whole text, prefix included', () => {
    expect(fault(codec.decode('data:image/png;base64,iV$', DEFAULT_BASE64, 'text'))).toMatchObject({
      offset: 24,
      position: 25,
    });
  });

  it('decodes a data URI in percent coding, and says so (E12)', () => {
    const result = codec.decode('data:text/plain,Bonjour%20Zap', DEFAULT_BASE64, 'text');
    expect(result).toMatchObject({
      kind: 'text',
      text: 'Bonjour Zap',
      notes: [{ code: 'data-uri-not-base64' }],
    });
    expect(fault(codec.decode('data:,a%zz', DEFAULT_BASE64, 'text'))).toMatchObject({
      code: 'bad-escape',
      value: '%zz',
      position: 8,
    });
  });

  it('parses the parts of a data URI', () => {
    expect(parseDataUri('  data:image/svg+xml;charset=utf-8;base64,PHN2Zz4=')).toEqual({
      type: 'image/svg+xml',
      base64: true,
      data: 'PHN2Zz4=',
      offset: 42,
    });
    expect(parseDataUri('Zg==')).toBeUndefined();
  });

  it('never decodes a disguised HTML page as an image (spec § 5)', () => {
    const html = btoaUtf8('<html><script>alert(1)</script></html>');
    const result = codec.decode(`data:image/png;base64,${html}`, DEFAULT_BASE64, 'file');
    expect(result).toMatchObject({ kind: 'file', detected: undefined });
  });
});

function btoaUtf8(value: string): string {
  return Base64Codec.write(new TextEncoder().encode(value), false);
}

describe('Base32', () => {
  const codec = new Base32Codec(MAX);

  it('encodes and decodes the vectors of RFC 4648', () => {
    for (const [plain, , base32] of VECTORS) {
      expect(out(codec.encode(text(plain), {}))).toBe(base32);
      expect(out(codec.decode(base32, {}, 'text'))).toBe(plain);
    }
  });

  it('round-trips hard texts', () => {
    for (const plain of HARD) {
      expect(out(codec.decode(out(codec.encode(text(plain), {})), {}, 'text'))).toBe(plain);
    }
  });

  it('ignores case, spaces and missing padding', () => {
    expect(out(codec.decode('mzxw 6ytb oi', {}, 'text'))).toBe('foobar');
  });

  it('places faults (E2)', () => {
    expect(fault(codec.decode('MZ1Q', {}, 'text'))).toMatchObject({
      code: 'invalid-char',
      char: '1',
      position: 3,
    });
    expect(fault(codec.decode('MZXı', {}, 'text'))).toMatchObject({ char: 'ı' });
    expect(fault(codec.decode('MY==MY==', {}, 'text'))).toMatchObject({ char: '=', position: 3 });
    expect(fault(codec.decode('MZX', {}, 'text'))).toMatchObject({
      code: 'missing-end',
      position: 4,
    });
  });
});

describe('separators each coding offers', () => {
  it('offers « none » only where the output reads back: never for decimal bytes', () => {
    expect(separatorsOf('hex')).toEqual(['space', 'none', 'comma', 'line']);
    expect(separatorsOf('code-points')).toContain('none');
    expect(separatorsOf('decimal')).toEqual(['space', 'comma', 'line']);
    // Without separators, decimal bytes cannot be read back: 1 2 and 12 look alike.
    const decimal = decimalCodec(MAX);
    expect(out(decimal.encode(text('\u0001\u0002'), { separator: 'none' }))).toBe('12');
  });
});

describe('hexadecimal, binary, octal, decimal bytes', () => {
  const hex = hexCodec(MAX);
  const binary = binaryCodec(MAX);
  const octal = octalCodec(MAX);
  const decimal = decimalCodec(MAX);

  it('writes the UTF-8 bytes with the separator chosen', () => {
    const cafe = text('Café');
    expect(out(hex.encode(cafe, { separator: 'space', upper: false }))).toBe('43 61 66 c3 a9');
    expect(out(hex.encode(cafe, { separator: 'none', upper: true }))).toBe('436166C3A9');
    expect(out(hex.encode(cafe, { separator: 'comma', upper: false }))).toBe('43, 61, 66, c3, a9');
    expect(out(binary.encode(text('é'), { separator: 'line' }))).toBe('11000011\n10101001');
    expect(out(octal.encode(text('é'), { separator: 'space' }))).toBe('303 251');
    expect(out(decimal.encode(text('a\0é'), { separator: 'space' }))).toBe('97 0 195 169');
  });

  it('round-trips hard texts with every separator', () => {
    for (const codec of [hex, binary, octal, decimal]) {
      for (const separator of ['space', 'none', 'comma', 'line'] as const) {
        for (const plain of HARD) {
          // Decimal bytes need a separator: « 9798 » is one number.
          if (codec === decimal && separator === 'none') continue;
          const encoded = out(codec.encode(text(plain), { separator, upper: false }));
          expect(out(codec.decode(encoded, { separator, upper: false }, 'text'))).toBe(plain);
        }
      }
    }
  });

  it('forgives prefixes and other separators', () => {
    const options = { separator: 'space', upper: false } as const;
    expect(out(hex.decode('0x43 0X61\t0x66', options, 'text'))).toBe('Caf');
    expect(out(hex.decode('\\x43\\x61', options, 'text'))).toBe('Ca');
    expect(out(hex.decode('43:61-66,67;68', options, 'text'))).toBe('Cafgh');
    expect(out(binary.decode('0b01000011 0b1100001', { separator: 'space' }, 'text'))).toBe('Ca');
    expect(out(binary.decode('0100001101100001', { separator: 'none' }, 'text'))).toBe('Ca');
    expect(out(octal.decode('\\303\\251', { separator: 'none' }, 'text'))).toBe('é');
    expect(out(octal.decode('0o303 0o251', { separator: 'space' }, 'text'))).toBe('é');
    expect(out(octal.decode('303251', { separator: 'none' }, 'text'))).toBe('é');
    expect(out(decimal.decode('67, 097', { separator: 'comma' }, 'text'))).toBe('Ca');
  });

  it('says a hex digit is missing (E2)', () => {
    expect(fault(hex.decode('43 616', { separator: 'space', upper: false }, 'text'))).toEqual({
      code: 'odd-digits',
      offset: 6,
      position: 7,
    });
  });

  it('says a group passes the largest byte (E2)', () => {
    expect(fault(decimal.decode('67 97 412', { separator: 'space' }, 'text'))).toEqual({
      code: 'byte-too-large',
      offset: 6,
      position: 7,
      value: '412',
      max: '255',
    });
    expect(fault(binary.decode('100000000', { separator: 'space' }, 'text'))).toMatchObject({
      value: '100000000',
      max: '11111111',
    });
    expect(fault(octal.decode('400', { separator: 'space' }, 'text'))).toMatchObject({
      value: '400',
      max: '377',
    });
    expect(fault(octal.decode('101777', { separator: 'none' }, 'text'))).toMatchObject({
      value: '777',
      position: 4,
    });
  });

  it('refuses a character that is not a digit of the base', () => {
    expect(fault(binary.decode('0102', { separator: 'none' }, 'text'))).toMatchObject({
      code: 'invalid-char',
      char: '2',
    });
    expect(fault(hex.decode('4g', { separator: 'none', upper: false }, 'text'))).toMatchObject({
      char: 'g',
      position: 2,
    });
  });

  it('refuses a result past the limit before writing it (E6)', () => {
    const small = binaryCodec(16);
    expect(fault(small.encode(text('ab'), { separator: 'space' }))).toEqual({
      code: 'output-too-large',
      limit: 16,
    });
    expect(out(small.encode(text('a'), { separator: 'space' }))).toBe('01100001');
    expect(fault(decimalCodec(3).encode(text('é'), { separator: 'none' }))).toMatchObject({
      code: 'output-too-large',
    });
  });

  it('notes half surrogates, which become U+FFFD', () => {
    expect(hex.encode(text('\ud83d'), { separator: 'space', upper: false })).toMatchObject({
      text: 'ef bf bd',
      notes: [{ code: 'lone-surrogates', count: 1 }],
    });
  });

  it('counts sizes for the status line', () => {
    expect(hex.encode(text('é'), { separator: 'space', upper: false })).toMatchObject({
      stats: { inputChars: 1, inputBytes: 2, outputChars: 5, outputBytes: 5 },
    });
    expect(hex.decode('c3 a9', { separator: 'space', upper: false }, 'text')).toMatchObject({
      stats: { inputChars: 5, inputBytes: 5, outputChars: 1, outputBytes: 2 },
    });
  });
});

describe('readGroups', () => {
  it('cuts groups and keeps where they start', () => {
    expect(readGroups(' 12,\n3', (code) => code >= 0x30 && code <= 0x39, [], false)).toEqual([
      { offset: 1, digits: '12' },
      { offset: 5, digits: '3' },
    ]);
  });
});
