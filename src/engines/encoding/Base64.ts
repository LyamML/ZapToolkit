import { ByteCodec, faultAt, type DecodedBytes } from './Codec';
import type { Base64Options, CodecFault } from './EncodingTypes';
import { Percent } from './Percent';

const STANDARD = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const URL_SAFE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Each character of both alphabets, by its value; base64url is read as well (spec 1). */
const VALUES: ReadonlyMap<string, number> = new Map([
  ...Array.from(STANDARD, (char, value) => [char, value] as const),
  ['-', 62],
  ['_', 63],
]);

const WHITE_SPACE = /\s/;

/** `Uint8Array.prototype.toBase64` and `Uint8Array.fromBase64` (recent browsers). */
interface NativeBase64 {
  toBase64(this: Uint8Array, options: { alphabet: string; omitPadding: boolean }): string;
}
interface NativeFromBase64 {
  fromBase64(text: string, options: { alphabet: string; lastChunkHandling: string }): Uint8Array;
}

function nativeAvailable(): boolean {
  return (
    typeof (Uint8Array.prototype as Partial<NativeBase64>).toBase64 === 'function' &&
    typeof (Uint8Array as Partial<NativeFromBase64>).fromBase64 === 'function'
  );
}

/** The data of a `data:` address and where it starts in the text. */
interface DataUriParts {
  readonly type: string;
  readonly base64: boolean;
  readonly data: string;
  readonly offset: number;
}

const DATA_URI = /^(\s*)data:([^,]*),/i;

/** `data:[<type>][;base64],<data>` (RFC 2397), the parameters of the type dropped. */
export function parseDataUri(text: string): DataUriParts | undefined {
  const match = DATA_URI.exec(text);
  if (match === null) return undefined;
  const parameters = (match[2] ?? '').split(';').map((part) => part.trim());
  const base64 = parameters.slice(1).some((part) => part.toLowerCase() === 'base64');
  return {
    type: parameters[0] ?? '',
    base64,
    data: text.slice(match[0].length),
    offset: match[0].length,
  };
}

/**
 * Base64 (RFC 4648 § 4 and § 5), written by Zap, never by `btoa` / `atob` (Latin-1 only).
 * The browser's own `toBase64` / `fromBase64` are used when it has them, behind the same
 * interface and the same tests. Decoding forgives white space, missing `=` and the URL
 * alphabet; a data URI is read as one (A5, E12).
 */
export class Base64Codec extends ByteCodec<Base64Options> {
  readonly id = 'base64';

  constructor(
    maxOutput: number,
    private readonly native: boolean = nativeAvailable(),
  ) {
    super(maxOutput);
  }

  protected encodedLength(bytes: Uint8Array, options: Base64Options, type: string): number {
    const prefix = options.dataUri ? dataUriPrefix(type).length : 0;
    const urlSafe = options.urlSafe && !options.dataUri;
    return prefix + (urlSafe ? Math.ceil((bytes.length * 4) / 3) : Math.ceil(bytes.length / 3) * 4);
  }

  protected encodeBytes(bytes: Uint8Array, options: Base64Options, type: string): string {
    // A data URI keeps the standard alphabet: that is what CSS and HTML read.
    const urlSafe = options.urlSafe && !options.dataUri;
    const text = this.native ? encodeNative(bytes, urlSafe) : Base64Codec.write(bytes, urlSafe);
    return options.dataUri ? `${dataUriPrefix(type)}${text}` : text;
  }

  protected decodeBytes(text: string): DecodedBytes | CodecFault {
    const uri = parseDataUri(text);
    if (uri !== undefined && !uri.base64) {
      // E12: `data:text/plain,Bonjour%20Zap`, in percent coding.
      const decoded = Percent.decode(text, false, uri.offset);
      if ('code' in decoded) return decoded;
      return {
        bytes: decoded.bytes,
        notes: [{ code: 'data-uri-not-base64' }],
        declaredType: uri.type,
      };
    }
    const start = uri?.offset ?? 0;
    const clean = Base64Codec.clean(text, start);
    if (typeof clean !== 'string') return clean;
    const bytes = this.native ? decodeNative(clean) : Base64Codec.read(clean);
    return { bytes, notes: [], declaredType: uri?.type };
  }

  /** Written by Zap: three bytes, four characters. */
  static write(bytes: Uint8Array, urlSafe: boolean): string {
    const alphabet = urlSafe ? URL_SAFE : STANDARD;
    const parts: string[] = [];
    let chunk = '';
    let index = 0;
    for (; index + 2 < bytes.length; index += 3) {
      const triple =
        ((bytes[index] ?? 0) << 16) | ((bytes[index + 1] ?? 0) << 8) | (bytes[index + 2] ?? 0);
      chunk +=
        (alphabet[triple >> 18] ?? '') +
        (alphabet[(triple >> 12) & 63] ?? '') +
        (alphabet[(triple >> 6) & 63] ?? '') +
        (alphabet[triple & 63] ?? '');
      if (chunk.length >= 16_384) {
        parts.push(chunk);
        chunk = '';
      }
    }
    const rest = bytes.length - index;
    if (rest > 0) {
      const first = bytes[index] ?? 0;
      const second = rest === 2 ? (bytes[index + 1] ?? 0) : 0;
      const pair = (first << 16) | (second << 8);
      chunk += (alphabet[pair >> 18] ?? '') + (alphabet[(pair >> 12) & 63] ?? '');
      chunk += rest === 2 ? (alphabet[(pair >> 6) & 63] ?? '') : '';
      if (!urlSafe) chunk += rest === 2 ? '=' : '==';
    }
    parts.push(chunk);
    return parts.join('');
  }

  /**
   * The characters of a Base64 in the standard alphabet, without spaces or padding, or the
   * fault: a character out of the alphabet, a `=` before the end, a last group of one.
   */
  static clean(text: string, start: number): string | CodecFault {
    const kept: string[] = [];
    let padding = -1;
    for (let offset = start; offset < text.length; offset += 1) {
      const char = text.charAt(offset);
      if (WHITE_SPACE.test(char)) continue;
      if (char === '=') {
        if (padding < 0) padding = offset;
        continue;
      }
      const value = VALUES.get(char);
      if (value === undefined) {
        const whole = String.fromCodePoint(text.codePointAt(offset) ?? 0);
        return faultAt(text, { code: 'invalid-char', offset, char: whole });
      }
      if (padding >= 0) {
        return faultAt(text, { code: 'invalid-char', offset: padding, char: '=' });
      }
      kept.push(STANDARD.charAt(value));
    }
    if (kept.length % 4 === 1) {
      return faultAt(text, { code: 'missing-end', offset: text.trimEnd().length });
    }
    return kept.join('');
  }

  /** Written by Zap: four characters, three bytes; the clean text has no padding. */
  static read(clean: string): Uint8Array {
    const bytes = new Uint8Array(Math.floor((clean.length * 3) / 4));
    let at = 0;
    let buffer = 0;
    let bits = 0;
    for (let index = 0; index < clean.length; index += 1) {
      buffer = (buffer << 6) | (VALUES.get(clean.charAt(index)) ?? 0);
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        bytes[at] = (buffer >> bits) & 0xff;
        at += 1;
      }
      buffer &= 0xff;
    }
    return bytes;
  }
}

function dataUriPrefix(type: string): string {
  return `data:${type === '' ? 'application/octet-stream' : type};base64,`;
}

function encodeNative(bytes: Uint8Array, urlSafe: boolean): string {
  return (bytes as Uint8Array & NativeBase64).toBase64({
    alphabet: urlSafe ? 'base64url' : 'base64',
    omitPadding: urlSafe,
  });
}

function decodeNative(clean: string): Uint8Array {
  return (Uint8Array as unknown as NativeFromBase64).fromBase64(clean, {
    alphabet: 'base64',
    lastChunkHandling: 'loose',
  });
}
