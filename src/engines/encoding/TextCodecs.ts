import { TextCodec, faultAt, type OutputWriter, type TextOutcome } from './Codec';
import type {
  CodecFault,
  EscapeOptions,
  HtmlOptions,
  NoOptions,
  RadixOptions,
  UrlOptions,
} from './EncodingTypes';
import { Percent } from './Percent';
import { SEPARATOR_TEXT, readGroups } from './Radix';
import { countCodePoints, countLoneSurrogates, isSurrogate } from './Utf8';

const MAX_CODE_POINT = 0x10ffff;
const HEX_DIGIT = /^[0-9a-f]$/i;

function isHigh(value: number): boolean {
  return value >= 0xd800 && value <= 0xdbff;
}

function isLow(value: number): boolean {
  return value >= 0xdc00 && value <= 0xdfff;
}

function upperHex(value: number, width: number): string {
  return value.toString(16).toUpperCase().padStart(width, '0');
}

/**
 * Code points (`U+0043 U+00E9 U+2713`): one per character, never per UTF-16 unit. Decoding
 * takes `U+`, `u+` and `0x`, with or without separators; a pair of halves is put together.
 */
export class CodePointCodec extends TextCodec<RadixOptions> {
  readonly id = 'code-points';

  protected override readonly codePoints = (
    input: string,
    output: string,
    decoding: boolean,
  ): number => countCodePoints(decoding ? output : input);

  protected encodeText(text: string, options: RadixOptions, out: OutputWriter): TextOutcome {
    const separator = SEPARATOR_TEXT[options.separator];
    let first = true;
    for (const char of text) {
      out.write(`${first ? '' : separator}U+${upperHex(char.codePointAt(0) ?? 0, 4)}`);
      first = false;
    }
    return { text: out.toString() };
  }

  protected decodeText(text: string, _options: RadixOptions, out: OutputWriter): TextOutcome {
    const groups = readGroups(
      text,
      (char) => HEX_DIGIT.test(char),
      [
        { text: 'u+', anywhere: true },
        { text: '0x', anywhere: false },
      ],
      false,
    );
    if (!Array.isArray(groups)) return groups;
    for (let index = 0; index < groups.length; index += 1) {
      const group = groups[index];
      if (group === undefined) break;
      const value = Number.parseInt(group.digits, 16);
      const written = `U+${group.digits.toUpperCase()}`;
      if (value > MAX_CODE_POINT || group.digits.replace(/^0+/, '').length > 6) {
        return faultAt(text, { code: 'beyond-unicode', offset: group.offset, value: written });
      }
      const next = groups[index + 1];
      const low = next === undefined ? 0 : Number.parseInt(next.digits, 16);
      if (isHigh(value) && next !== undefined && isLow(low)) {
        out.write(String.fromCharCode(value, low));
        index += 1;
      } else if (isSurrogate(value)) {
        return faultAt(text, { code: 'lone-half', offset: group.offset, value: written });
      } else {
        out.write(String.fromCodePoint(value));
      }
    }
    return { text: out.toString() };
  }
}

/** Printable ASCII, and the line breaks and tabs that shape a text: kept as they are. */
function keptByEscapes(code: number): boolean {
  return (code >= 0x20 && code < 0x7f) || code === 0x0a || code === 0x0d || code === 0x09;
}

/**
 * Escapes (`é`, `\u{1F600}`): ASCII kept, the rest escaped, `\` doubled so the way back
 * is exact. Decoding reads `\uXXXX` (pairs put together), `\u{…}`, `\xXX` and `\\`; any other
 * backslash stays as it is.
 */
export class EscapeCodec extends TextCodec<EscapeOptions> {
  readonly id = 'escapes';

  protected encodeText(text: string, options: EscapeOptions, out: OutputWriter): TextOutcome {
    for (const char of text) {
      const code = char.codePointAt(0) ?? 0;
      if (char === '\\') out.write('\\\\');
      else if (keptByEscapes(code)) out.write(char);
      else if (options.style === 'braces') out.write(`\\u{${code.toString(16)}}`);
      else {
        for (let unit = 0; unit < char.length; unit += 1) {
          out.write(`\\u${char.charCodeAt(unit).toString(16).padStart(4, '0')}`);
        }
      }
    }
    return { text: out.toString() };
  }

  protected decodeText(text: string, _options: EscapeOptions, out: OutputWriter): TextOutcome {
    let offset = 0;
    while (offset < text.length) {
      const at = text.indexOf('\\', offset);
      if (at < 0) {
        out.write(text.slice(offset));
        break;
      }
      out.write(text.slice(offset, at));
      const read = readEscape(text, at);
      if ('code' in read) return read;
      out.write(read.text);
      offset = read.end;
    }
    return { text: out.toString() };
  }
}

/** One escape at `at` (a backslash): what it stands for and where it ends, or the fault. */
function readEscape(text: string, at: number): { text: string; end: number } | CodecFault {
  const kind = text.charAt(at + 1);
  if (kind === '\\') return { text: '\\', end: at + 2 };
  if (kind === 'x') {
    const digits = text.slice(at + 2, at + 4);
    return /^[0-9a-f]{2}$/i.test(digits)
      ? { text: String.fromCharCode(Number.parseInt(digits, 16)), end: at + 4 }
      : faultAt(text, { code: 'bad-escape', offset: at, value: `\\x${digits}` });
  }
  if (kind !== 'u') return { text: `\\${kind}`, end: at + 2 };
  if (text.charAt(at + 2) === '{') {
    const close = text.indexOf('}', at + 3);
    const digits = close < 0 ? '' : text.slice(at + 3, close);
    if (!/^[0-9a-f]{1,8}$/i.test(digits)) {
      return faultAt(text, {
        code: 'bad-escape',
        offset: at,
        value: close < 0 ? text.slice(at, at + 4) : text.slice(at, close + 1),
      });
    }
    const value = Number.parseInt(digits, 16);
    const written = text.slice(at, close + 1);
    if (value > MAX_CODE_POINT)
      return faultAt(text, { code: 'beyond-unicode', offset: at, value: written });
    if (isSurrogate(value)) return faultAt(text, { code: 'lone-half', offset: at, value: written });
    return { text: String.fromCodePoint(value), end: close + 1 };
  }
  const digits = text.slice(at + 2, at + 6);
  if (!/^[0-9a-f]{4}$/i.test(digits)) {
    return faultAt(text, { code: 'bad-escape', offset: at, value: `\\u${digits}` });
  }
  const unit = Number.parseInt(digits, 16);
  if (!isSurrogate(unit)) return { text: String.fromCharCode(unit), end: at + 6 };
  const next = /^\\u([0-9a-f]{4})/i.exec(text.slice(at + 6, at + 12));
  const low = next?.[1] === undefined ? 0 : Number.parseInt(next[1], 16);
  if (isHigh(unit) && isLow(low)) return { text: String.fromCharCode(unit, low), end: at + 12 };
  return faultAt(text, { code: 'lone-half', offset: at, value: `\\u${digits}` });
}

const COMPONENT_KEPT = /[A-Za-z0-9\-_.!~*'()]/;
const URI_KEPT = /[A-Za-z0-9\-_.!~*'();,/?:@&=+$#]/;
const FORM_KEPT = /[A-Za-z0-9*\-._]/;

/**
 * URL (percent coding): « Composant » as `encodeURIComponent`, « Adresse entière » as
 * `encodeURI`, « Formulaire » as an HTML form (`+` for a space). Written by Zap from the UTF-8
 * bytes, so a half surrogate never throws; the size is known before anything is written.
 * Decoding checks every `%` first (spec E2), then reads the bytes as strict UTF-8 (E3).
 */
export class UrlCodec extends TextCodec<UrlOptions> {
  readonly id = 'url';

  protected encodeText(text: string, options: UrlOptions, out: OutputWriter): TextOutcome {
    const kept =
      options.mode === 'form' ? FORM_KEPT : options.mode === 'uri' ? URI_KEPT : COMPONENT_KEPT;
    const bytes = new TextEncoder().encode(text);
    const written = Array.from({ length: 256 }, (_, byte) => {
      const char = String.fromCharCode(byte);
      if (options.mode === 'form' && byte === 0x20) return '+';
      return byte < 0x80 && kept.test(char) ? char : `%${upperHex(byte, 2)}`;
    });
    let size = 0;
    for (const byte of bytes) size += written[byte]?.length ?? 0;
    // Measured first: nothing is written past the limit (E6).
    out.reserve(size);
    const parts: string[] = [];
    for (const byte of bytes) parts.push(written[byte] ?? '');
    const lone = countLoneSurrogates(text);
    return {
      text: parts.join(''),
      notes: lone > 0 ? [{ code: 'lone-surrogates', count: lone }] : [],
    };
  }

  protected decodeText(text: string, options: UrlOptions): TextOutcome {
    return Percent.decode(text, options.plusIsSpace);
  }
}

/** The function of `entities` that decodes HTML, loaded only for « Entités HTML », Décoder. */
export type HtmlDecoder = (html: string) => string;

const NAMED_ENTITY = /&([A-Za-z][A-Za-z0-9]*);/g;
const SHOWN_UNKNOWN = 3;

/**
 * HTML entities. Encoding writes `&amp; &lt; &gt;`, the quotes and the characters past ASCII on
 * demand. Decoding uses the table of the WHATWG (`entities`), as a browser reads a text; the
 * result is a text, never parsed as HTML (spec § 5). An unknown entity stays, noted.
 */
export class HtmlEntityCodec extends TextCodec<HtmlOptions> {
  readonly id = 'html';

  constructor(
    maxOutput: number,
    private readonly decoder: () => HtmlDecoder,
  ) {
    super(maxOutput);
  }

  protected encodeText(text: string, options: HtmlOptions, out: OutputWriter): TextOutcome {
    for (const char of text) {
      const code = char.codePointAt(0) ?? 0;
      if (char === '&') out.write('&amp;');
      else if (char === '<') out.write('&lt;');
      else if (char === '>') out.write('&gt;');
      else if (options.quotes && char === '"') out.write('&quot;');
      else if (options.quotes && char === "'") out.write('&#39;');
      else if (options.nonAscii && code > 0x7e) out.write(`&#x${upperHex(code, 1)};`);
      else out.write(char);
    }
    return { text: out.toString() };
  }

  protected decodeText(text: string, _options: HtmlOptions, out: OutputWriter): TextOutcome {
    const decode = this.decoder();
    out.write(decode(text));
    const unknown = new Set<string>();
    for (const match of text.matchAll(NAMED_ENTITY)) {
      if (decode(match[0]) === match[0]) unknown.add(match[0]);
    }
    const names = [...unknown];
    return {
      text: out.toString(),
      notes:
        names.length === 0
          ? []
          : [{ code: 'unknown-entity', names: names.slice(0, SHOWN_UNKNOWN), count: names.length }],
    };
  }
}

/** ROT13: the 26 letters of ASCII turned by 13, both ways; « é » stays « é » (spec 2.2). */
export class Rot13Codec extends TextCodec<NoOptions> {
  readonly id = 'rot13';

  protected encodeText(text: string, _options: NoOptions, out: OutputWriter): TextOutcome {
    out.write(
      text.replace(/[A-Za-z]/g, (letter) => {
        const base = letter <= 'Z' ? 65 : 97;
        return String.fromCharCode(((letter.charCodeAt(0) - base + 13) % 26) + base);
      }),
    );
    return { text: out.toString() };
  }

  protected decodeText(text: string, options: NoOptions, out: OutputWriter): TextOutcome {
    return this.encodeText(text, options, out);
  }
}
