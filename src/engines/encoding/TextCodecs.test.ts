import { decodeHTML, DecodingMode } from 'entities/decode';
import { describe, expect, it } from 'vitest';

import type { CodecInput, CodecResult, HtmlOptions, UrlOptions } from './EncodingTypes';
import { CodePointCodec, EscapeCodec, HtmlEntityCodec, Rot13Codec, UrlCodec } from './TextCodecs';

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

const HARD = [
  'Café crème à 2 € ✓',
  '😀👍🏽 family: 👨‍👩‍👧',
  'é ñ',
  'a\0b\0',
  '﻿start',
  'abc‮def',
  'line 1\r\nline 2\n\ttab',
  'back\\slash \\u0041 %41 &amp; <b>',
  '',
];

describe('code points', () => {
  const codec = new CodePointCodec(MAX);
  const space = { separator: 'space' } as const;

  it('writes one U+ per character, never per UTF-16 unit', () => {
    expect(out(codec.encode(text('Cé✓😀'), space))).toBe('U+0043 U+00E9 U+2713 U+1F600');
    expect(out(codec.encode(text('ab'), { separator: 'comma' }))).toBe('U+0061, U+0062');
  });

  it('round-trips hard texts with every separator', () => {
    for (const separator of ['space', 'none', 'comma', 'line'] as const) {
      for (const plain of HARD) {
        expect(out(codec.decode(out(codec.encode(text(plain), { separator })), space))).toBe(plain);
      }
    }
  });

  it('reads u+, 0x, any case, and puts a pair of halves together', () => {
    expect(out(codec.decode('u+00e9 0xE9 U+1f600', space))).toBe('éé😀');
    expect(out(codec.decode('U+D83D U+DE00', space))).toBe('😀');
  });

  it('counts the code points for the status line', () => {
    expect(codec.encode(text('Café'), space)).toMatchObject({ stats: { codePoints: 4 } });
    expect(codec.decode('U+0043 U+1F600', space)).toMatchObject({
      stats: { codePoints: 2, outputChars: 2, outputBytes: 5 },
    });
  });

  it('refuses a value past U+10FFFF and a half alone (E2)', () => {
    expect(fault(codec.decode('U+0041 U+110000', space))).toEqual({
      code: 'beyond-unicode',
      offset: 9,
      position: 10,
      value: 'U+110000',
    });
    expect(fault(codec.decode('U+00000000000041FFFFFFFF', space))).toMatchObject({
      code: 'beyond-unicode',
    });
    expect(fault(codec.decode('U+D83D', space))).toMatchObject({
      code: 'lone-half',
      value: 'U+D83D',
    });
    expect(fault(codec.decode('U+DE00 U+D83D', space))).toMatchObject({ value: 'U+DE00' });
    expect(fault(codec.decode('U+00G1', space))).toMatchObject({ code: 'invalid-char', char: 'G' });
  });

  it('writes a half surrogate alone as U+FFFD, noted, so the way back works', () => {
    const encoded = codec.encode(text('a\ud83d'), space);
    expect(out(encoded)).toBe('U+0061 U+FFFD');
    expect(encoded.kind === 'text' && encoded.notes).toEqual([
      { code: 'lone-surrogates', count: 1 },
    ]);
    expect(out(codec.decode('U+0061 U+FFFD', space))).toBe('a\ufffd');
  });
});

describe('escapes', () => {
  const codec = new EscapeCodec(MAX);
  const u4 = { style: 'u4' } as const;
  const braces = { style: 'braces' } as const;

  it('keeps ASCII and escapes the rest, pairs for past U+FFFF', () => {
    expect(out(codec.encode(text('Café 😀'), u4))).toBe('Caf\\u00e9 \\ud83d\\ude00');
    expect(out(codec.encode(text('Café 😀'), braces))).toBe('Caf\\u{e9} \\u{1f600}');
    expect(out(codec.encode(text('a\0\\'), u4))).toBe('a\\u0000\\\\');
    expect(out(codec.encode(text('a\nb\tc\r'), u4))).toBe('a\nb\tc\r');
  });

  it('round-trips hard texts in both styles', () => {
    for (const options of [u4, braces]) {
      for (const plain of HARD) {
        expect(out(codec.decode(out(codec.encode(text(plain), options)), u4))).toBe(plain);
      }
    }
  });

  it('reads \\uXXXX, \\u{…}, \\xXX and \\\\, other backslashes kept', () => {
    expect(out(codec.decode('\\u00E9\\u{1F600}\\x41\\\\ \\n', u4))).toBe('é😀A\\ \\n');
    expect(out(codec.decode('\\uD83D\\uDE00', u4))).toBe('😀');
    expect(out(codec.decode('end\\', u4))).toBe('end\\');
  });

  it('reads \\xXX as one character each, as JavaScript does, never as UTF-8 bytes', () => {
    expect(out(codec.decode('\\xc3\\xa9', u4))).toBe('Ã©');
  });

  it('refuses a half alone, a value past U+10FFFF and a broken escape (E2)', () => {
    expect(fault(codec.decode('ab\\uD83D', u4))).toEqual({
      code: 'lone-half',
      offset: 2,
      position: 3,
      value: '\\uD83D',
    });
    expect(fault(codec.decode('\\uD83D\\u0041', u4))).toMatchObject({ code: 'lone-half' });
    expect(fault(codec.decode('\\u{D83D}', u4))).toMatchObject({ code: 'lone-half' });
    expect(fault(codec.decode('\\u{110000}', u4))).toMatchObject({
      code: 'beyond-unicode',
      value: '\\u{110000}',
    });
    expect(fault(codec.decode('x\\u12', u4))).toMatchObject({ code: 'bad-escape', value: '\\u12' });
    expect(fault(codec.decode('\\u{zz}', u4))).toMatchObject({ value: '\\u{zz}' });
    expect(fault(codec.decode('\\u{12', u4))).toMatchObject({ value: '\\u{1' });
    expect(fault(codec.decode('\\xg', u4))).toMatchObject({ value: '\\xg' });
  });

  it('notes the invisible characters of a decoded text (spec § 5)', () => {
    expect(codec.decode('a\\u202eb\\u200b', u4)).toMatchObject({
      notes: [{ code: 'invisible', count: 2 }],
    });
    expect(codec.encode(text('a‮b'), u4)).toMatchObject({ notes: [] });
  });
});

describe('URL', () => {
  const codec = new UrlCodec(MAX);
  const mode = (value: UrlOptions['mode']): UrlOptions => ({ mode: value, plusIsSpace: true });

  it('encodes as encodeURIComponent and encodeURI do', () => {
    const samples = ['https://lyamml.fr/?q=café crème&page=2', "a!~*'()b;,/?:@&=+$#", ...HARD];
    for (const sample of samples) {
      expect(out(codec.encode(text(sample), mode('component')))).toBe(encodeURIComponent(sample));
      expect(out(codec.encode(text(sample), mode('uri')))).toBe(encodeURI(sample));
    }
  });

  it('encodes a form with + for spaces', () => {
    expect(out(codec.encode(text("a b~é*!'"), mode('form')))).toBe('a+b%7E%C3%A9*%21%27');
  });

  it('never throws on a half surrogate', () => {
    expect(codec.encode(text('a\ud83d'), mode('component'))).toMatchObject({
      text: 'a%EF%BF%BD',
      notes: [{ code: 'lone-surrogates', count: 1 }],
    });
  });

  it('decodes characters past ASCII written as they are, beside escapes', () => {
    expect(out(codec.decode('crème%20brûlée+😀%21', mode('form')))).toBe('crème brûlée 😀!');
  });

  it('round-trips hard texts', () => {
    for (const plain of HARD) {
      for (const value of ['component', 'uri', 'form'] as const) {
        const encoded = out(codec.encode(text(plain), mode(value)));
        expect(out(codec.decode(encoded, { mode: value, plusIsSpace: value === 'form' }))).toBe(
          plain,
        );
      }
    }
  });

  it('reads + as a space only when asked', () => {
    expect(out(codec.decode('a+b%20c', mode('component')))).toBe('a b c');
    expect(out(codec.decode('a+b', { mode: 'component', plusIsSpace: false }))).toBe('a+b');
  });

  it('places a % without two hex digits (E2)', () => {
    expect(fault(codec.decode('caf%C3%A9 %zz', mode('component')))).toEqual({
      code: 'bad-escape',
      offset: 10,
      position: 11,
      value: '%zz',
    });
    expect(fault(codec.decode('100%', mode('component')))).toMatchObject({ value: '%' });
  });

  it('shows bytes that are not UTF-8 (E3)', () => {
    expect(codec.decode('a%FF', mode('component'))).toMatchObject({
      kind: 'not-utf8',
      byte: 2,
      hex: '61 ff',
    });
  });

  it('refuses a result past the limit before writing it (E6)', () => {
    expect(fault(new UrlCodec(8).encode(text('ééé'), mode('component')))).toMatchObject({
      code: 'output-too-large',
    });
  });
});

describe('HTML entities', () => {
  const decoder = (html: string): string => decodeHTML(html, DecodingMode.Legacy);
  const codec = new HtmlEntityCodec(MAX, () => decoder);
  const plain: HtmlOptions = { quotes: false, nonAscii: false };
  const all: HtmlOptions = { quotes: true, nonAscii: true };

  it('escapes & < > always, quotes and non-ASCII on demand', () => {
    const sample = '<p class="note">Café & l\'été</p>';
    expect(out(codec.encode(text(sample), plain))).toBe(
      '&lt;p class="note"&gt;Café &amp; l\'été&lt;/p&gt;',
    );
    expect(out(codec.encode(text(sample), all))).toBe(
      '&lt;p class=&quot;note&quot;&gt;Caf&#xE9; &amp; l&#39;&#xE9;t&#xE9;&lt;/p&gt;',
    );
    expect(out(codec.encode(text('😀'), all))).toBe('&#x1F600;');
  });

  it('round-trips hard texts', () => {
    for (const sample of HARD) {
      for (const options of [plain, all]) {
        expect(out(codec.decode(out(codec.encode(text(sample), options)), plain))).toBe(sample);
      }
    }
  });

  it('decodes named, decimal and hexadecimal entities, with or without ;', () => {
    expect(out(codec.decode('&eacute;&#233;&#xE9;&amp &copy; &NotEqualTilde;', plain))).toBe(
      'ééé& © ≂̸',
    );
  });

  it('gives a text, never markup to render (spec § 5)', () => {
    expect(out(codec.decode('&lt;img src=x onerror=alert(1)&gt;', plain))).toBe(
      '<img src=x onerror=alert(1)>',
    );
  });

  it('keeps an unknown entity and notes it (E2)', () => {
    expect(codec.decode('&foo; &bar; &foo; &baz; &qux; &amp;', plain)).toMatchObject({
      text: '&foo; &bar; &foo; &baz; &qux; &',
      notes: [{ code: 'unknown-entity', names: ['&foo;', '&bar;', '&baz;'], count: 4 }],
    });
  });
});

describe('ROT13', () => {
  const codec = new Rot13Codec(MAX);

  it('turns the 26 ASCII letters only, and twice gives the text back', () => {
    expect(out(codec.encode(text('Hello, World! é'), {}))).toBe('Uryyb, Jbeyq! é');
    for (const sample of HARD) {
      expect(out(codec.decode(out(codec.encode(text(sample), {})), {}))).toBe(sample);
    }
  });
});

describe('codings of characters and files', () => {
  it('read the bytes of a file as UTF-8 first', () => {
    const codec = new Rot13Codec(MAX);
    const bytes = new TextEncoder().encode('abc');
    expect(out(codec.encode({ kind: 'bytes', bytes, type: '' }, {}))).toBe('nop');
    expect(
      codec.encode({ kind: 'bytes', bytes: new Uint8Array([0xff]), type: '' }, {}),
    ).toMatchObject({ kind: 'not-utf8', byte: 1 });
  });

  it('stop past the output limit (E6)', () => {
    expect(fault(new EscapeCodec(10).encode(text('ééé'), { style: 'u4' }))).toEqual({
      code: 'output-too-large',
      limit: 10,
    });
  });
});

describe('half surrogates and C1 controls, there and back', () => {
  const lone = 'x\udc00y';

  it('escapes: U+FFFD with a note, and the escapes decode', () => {
    const codec = new EscapeCodec(MAX);
    const encoded = codec.encode(text(lone), { style: 'u4' });
    expect(out(encoded)).toBe('x\\ufffdy');
    expect(encoded.kind === 'text' && encoded.notes).toEqual([
      { code: 'lone-surrogates', count: 1 },
    ]);
    expect(out(codec.decode(out(encoded), { style: 'u4' }))).toBe('x\ufffdy');
  });

  it('HTML: U+FFFD with a note; U+0080 to U+009F stay as they are', () => {
    const codec = new HtmlEntityCodec(MAX, () => (html) => decodeHTML(html, DecodingMode.Legacy));
    const options = { quotes: true, nonAscii: true };
    const encoded = codec.encode(text(`${lone}\u0080\u009f\u00a0é\u007f`), options);
    expect(out(encoded)).toBe('x&#xFFFD;y\u0080\u009f&#xA0;&#xE9;&#x7F;');
    expect(encoded.kind === 'text' && encoded.notes).toEqual([
      { code: 'lone-surrogates', count: 1 },
    ]);
    expect(out(codec.decode(out(encoded), options))).toBe('x\ufffdy\u0080\u009f\u00a0é\u007f');
  });
});
