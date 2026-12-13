import { ByteCodec, faultAt, type DecodedBytes } from './Codec';
import type { CodecFault, NoOptions } from './EncodingTypes';
import { asciiText, isWhiteSpace } from './Scan';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
/** Each letter (either case) and digit of the alphabet by its code, -1 for the others. */
const VALUES = new Int8Array(128).fill(-1);
for (let value = 0; value < 32; value += 1) {
  const code = ALPHABET.charCodeAt(value);
  VALUES[code] = value;
  if (value < 26) VALUES[code + 32] = value;
}

/** Characters a last group may have: 8 bits make 2, 16 make 4, 24 make 5, 32 make 7. */
const VALID_ENDS = new Set([0, 2, 4, 5, 7]);

/**
 * Base32 (RFC 4648 § 6): upper case, with `=`. Decoding ignores case and spaces and forgives
 * missing `=`.
 */
export class Base32Codec extends ByteCodec<NoOptions> {
  readonly id = 'base32';

  protected encodedLength(bytes: Uint8Array): number {
    return Math.ceil(bytes.length / 5) * 8;
  }

  protected encodeBytes(bytes: Uint8Array): string {
    const out = new Uint8Array(Math.ceil(bytes.length / 5) * 8).fill(0x3d);
    let at = 0;
    let buffer = 0;
    let bits = 0;
    for (const byte of bytes) {
      buffer = ((buffer << 8) | byte) & 0xffff;
      bits += 8;
      while (bits >= 5) {
        bits -= 5;
        out[at] = ALPHABET.charCodeAt((buffer >> bits) & 31);
        at += 1;
      }
    }
    if (bits > 0) out[at] = ALPHABET.charCodeAt((buffer << (5 - bits)) & 31);
    return asciiText(out);
  }

  protected decodeBytes(text: string): DecodedBytes | CodecFault {
    const values = new Uint8Array(text.length);
    let count = 0;
    let padding = -1;
    for (let offset = 0; offset < text.length; offset += 1) {
      const code = text.charCodeAt(offset);
      if (isWhiteSpace(code)) continue;
      if (code === 0x3d) {
        if (padding < 0) padding = offset;
        continue;
      }
      // ASCII letters only: `ı` must not pass for `I`.
      const value = code < 128 ? (VALUES[code] ?? -1) : -1;
      if (value < 0) {
        const whole = String.fromCodePoint(text.codePointAt(offset) ?? 0);
        return faultAt(text, { code: 'invalid-char', offset, char: whole });
      }
      if (padding >= 0) return faultAt(text, { code: 'invalid-char', offset: padding, char: '=' });
      values[count] = value;
      count += 1;
    }
    if (!VALID_ENDS.has(count % 8)) {
      return faultAt(text, { code: 'missing-end', offset: text.trimEnd().length });
    }
    const bytes = new Uint8Array(Math.floor((count * 5) / 8));
    let at = 0;
    let buffer = 0;
    let bits = 0;
    for (let index = 0; index < count; index += 1) {
      buffer = ((buffer << 5) | (values[index] ?? 0)) & 0xffff;
      bits += 5;
      if (bits >= 8) {
        bits -= 8;
        bytes[at] = (buffer >> bits) & 0xff;
        at += 1;
      }
    }
    return { bytes, notes: [] };
  }
}
