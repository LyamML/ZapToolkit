import { TextCodec, faultAt, type OutputWriter, type TextOutcome } from './Codec';
import type {
  CodecFault,
  CodecNote,
  EscapeOptions,
  HtmlOptions,
  NoOptions,
  RadixOptions,
  UrlOptions,
} from './EncodingTypes';
import { Percent } from './Percent';
import { SEPARATOR_TEXT, scanGroups } from './Radix';
import { hexPair, hexValue, wellFormed } from './Scan';
import { countCodePoints, countLoneSurrogates, isSurrogate } from './Utf8';

const MAX_CODE_POINT = 0x10ffff;

function isHigh(value: number): boolean {
  return value >= 0xd800 && value <= 0xdbff;
}

function isLow(value: number): boolean {
  return value >= 0xdc00 && value <= 0xdfff;
}

function upperHex(value: number, width: number): string {
  return value.toString(16).toUpperCase().padStart(width, '0');
}

/** The note for half surrogates turned into U+FFFD before coding (spec § 5). */
function loneNotes(lone: number): CodecNote[] {
  return lone > 0 ? [{ code: 'lone-surrogates', count: lone }] : [];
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

  protected encodeText(source: string, options: RadixOptions, out: OutputWriter): TextOutcome {
    // A half surrogate alone has no code point of its own: U+FFFD, noted, so ⇄ reads it back.
    const { text, lone } = wellFormed(source);
    const separator = SEPARATOR_TEXT[options.separator];
    const names = new Map<number, string>();
    let piece: string[] = [];
    let first = true;
    const flush = (): void => {
      if (piece.length === 0) return;
      out.write(`${first ? '' : separator}${piece.join(separator)}`);
      first = false;
      piece = [];
    };
    for (let index = 0; index < text.length; index += 1) {
      const code = text.codePointAt(index) ?? 0;
      if (code > 0xffff) index += 1;
      let name = names.get(code);
      if (name === undefined) {
        name = `U+${upperHex(code, 4)}`;
        names.set(code, name);
      }
      piece.push(name);
      if (piece.length === 65_536) flush();
    }
    flush();
    return { text: out.toString(), notes: loneNotes(lone) };
  }

  protected decodeText(text: string, _options: RadixOptions, out: OutputWriter): TextOutcome {
    // A high half waits for the next group: a pair of halves makes one character.
    let pending: { start: number; value: number } | undefined;
    let piece = '';
    const write = (chars: string): void => {
      piece += chars;
      if (piece.length > 8192) {
        out.write(piece);
        piece = '';
      }
    };
    const fault = scanGroups(
      text,
      (code) => hexValue(code) >= 0,
      [
        { text: 'u+', anywhere: true },
        { text: '0x', anywhere: false },
      ],
      false,
      (start, end) => {
        let first = start;
        while (first < end - 1 && text.charCodeAt(first) === 0x30) first += 1;
        let value = 0;
        for (let index = first; index < end; index += 1) {
          value = value * 16 + hexValue(text.charCodeAt(index));
        }
        const written = (): string => `U+${text.slice(start, end).toUpperCase()}`;
        if (end - first > 6 || value > MAX_CODE_POINT) {
          return faultAt(text, { code: 'beyond-unicode', offset: start, value: written() });
        }
        if (pending !== undefined) {
          const high = pending;
          pending = undefined;
          if (isLow(value)) {
            write(String.fromCharCode(high.value, value));
            return undefined;
          }
          return faultAt(text, {
            code: 'lone-half',
            offset: high.start,
            value: `U+${upperHex(high.value, 4)}`,
          });
        }
        if (isHigh(value)) {
          pending = { start, value };
          return undefined;
        }
        if (isSurrogate(value)) {
          return faultAt(text, { code: 'lone-half', offset: start, value: written() });
        }
        write(String.fromCodePoint(value));
        return undefined;
      },
    );
    if (fault !== undefined) return fault;
    if (pending !== undefined) {
      return faultAt(text, {
        code: 'lone-half',
        offset: pending.start,
        value: `U+${upperHex(pending.value, 4)}`,
      });
    }
    out.write(piece);
    return { text: out.toString() };
  }
}

/** What escapes write: a backslash, and all but printable ASCII, line breaks and tabs. */
const ESCAPED = /\\|[^\x20-\x7e\n\r\t]/gu;

/**
 * Escapes (`é`, `\u{1F600}`): ASCII kept, the rest escaped, `\` doubled so the way back
 * is exact. Decoding reads `\uXXXX` (pairs put together), `\u{…}`, `\xXX` and `\\`; any other
 * backslash stays as it is.
 */
export class EscapeCodec extends TextCodec<EscapeOptions> {
  readonly id = 'escapes';

  protected encodeText(source: string, options: EscapeOptions, out: OutputWriter): TextOutcome {
    const { text, lone } = wellFormed(source);
    out.write(
      text.replace(ESCAPED, (char) => {
        if (char === '\\') return '\\\\';
        if (options.style === 'braces') return `\\u{${(char.codePointAt(0) ?? 0).toString(16)}}`;
        let written = '';
        for (let unit = 0; unit < char.length; unit += 1) {
          written += `\\u${char.charCodeAt(unit).toString(16).padStart(4, '0')}`;
        }
        return written;
      }),
    );
    return { text: out.toString(), notes: loneNotes(lone) };
  }

  protected decodeText(text: string, _options: EscapeOptions, out: OutputWriter): TextOutcome {
    let offset = 0;
    while (offset < text.length) {
      const at = text.indexOf('\\', offset);
      if (at < 0) {
        out.write(text.slice(offset));
        break;
      }
      if (at > offset) out.write(text.slice(offset, at));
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
    const value = hexPair(text, at + 2);
    return value >= 0
      ? { text: String.fromCharCode(value), end: at + 4 }
      : faultAt(text, {
          code: 'bad-escape',
          offset: at,
          value: `\\x${text.slice(at + 2, at + 4)}`,
        });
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
  const high = hexPair(text, at + 2);
  const low4 = hexPair(text, at + 4);
  if (high < 0 || low4 < 0) {
    return faultAt(text, { code: 'bad-escape', offset: at, value: `\\u${digits}` });
  }
  const unit = high * 256 + low4;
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

const HTML_NAMED: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
/*
 * Past ASCII: from U+007F, but U+0080 to U+009F stay as they are: an HTML reader turns
 * `&#x80;` into « € » (the Windows-1252 table), so the way back would not be exact.
 */
const HTML_MARKUP = /[&<>]/g;
const HTML_QUOTED = /[&<>"']/g;
const HTML_ALL = /[&<>\x7f\u00a0-\u{10ffff}]/gu;
const HTML_ALL_QUOTED = /[&<>"'\x7f\u00a0-\u{10ffff}]/gu;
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

  protected encodeText(source: string, options: HtmlOptions, out: OutputWriter): TextOutcome {
    const { text, lone } = wellFormed(source);
    const pattern = options.nonAscii
      ? options.quotes
        ? HTML_ALL_QUOTED
        : HTML_ALL
      : options.quotes
        ? HTML_QUOTED
        : HTML_MARKUP;
    out.write(
      text.replace(pattern, (char) => {
        const named = HTML_NAMED[char];
        return named ?? `&#x${upperHex(char.codePointAt(0) ?? 0, 1)};`;
      }),
    );
    return { text: out.toString(), notes: loneNotes(lone) };
  }

  protected decodeText(text: string, _options: HtmlOptions, out: OutputWriter): TextOutcome {
    const decode = this.decoder();
    out.write(decode(text));
    const unknown = new Set<string>();
    const known = new Set<string>();
    for (const match of text.matchAll(NAMED_ENTITY)) {
      const entity = match[0];
      if (known.has(entity) || unknown.has(entity)) continue;
      if (decode(entity) === entity) unknown.add(entity);
      else known.add(entity);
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
