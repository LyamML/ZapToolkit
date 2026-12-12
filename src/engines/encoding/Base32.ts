import { ByteCodec, faultAt, type DecodedBytes } from './Codec';
import type { CodecFault, NoOptions } from './EncodingTypes';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const WHITE_SPACE = /\s/;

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
    const parts: string[] = [];
    let chunk = '';
    let buffer = 0;
    let bits = 0;
    for (const byte of bytes) {
      buffer = ((buffer << 8) | byte) & 0xffff;
      bits += 8;
      while (bits >= 5) {
        bits -= 5;
        chunk += ALPHABET.charAt((buffer >> bits) & 31);
      }
      if (chunk.length >= 16_384) {
        parts.push(chunk);
        chunk = '';
      }
    }
    if (bits > 0) chunk += ALPHABET.charAt((buffer << (5 - bits)) & 31);
    parts.push(chunk);
    const text = parts.join('');
    return text.padEnd(Math.ceil(text.length / 8) * 8, '=');
  }

  protected decodeBytes(text: string): DecodedBytes | CodecFault {
    const values: number[] = [];
    let padding = -1;
    for (let offset = 0; offset < text.length; offset += 1) {
      const char = text.charAt(offset);
      if (WHITE_SPACE.test(char)) continue;
      if (char === '=') {
        if (padding < 0) padding = offset;
        continue;
      }
      // ASCII letters only: `ı` must not pass for `I`.
      const value = ALPHABET.indexOf(char >= 'a' && char <= 'z' ? char.toUpperCase() : char);
      if (value < 0) {
        const whole = String.fromCodePoint(text.codePointAt(offset) ?? 0);
        return faultAt(text, { code: 'invalid-char', offset, char: whole });
      }
      if (padding >= 0) return faultAt(text, { code: 'invalid-char', offset: padding, char: '=' });
      values.push(value);
    }
    if (!VALID_ENDS.has(values.length % 8)) {
      return faultAt(text, { code: 'missing-end', offset: text.trimEnd().length });
    }
    const bytes = new Uint8Array(Math.floor((values.length * 5) / 8));
    let at = 0;
    let buffer = 0;
    let bits = 0;
    for (const value of values) {
      buffer = ((buffer << 5) | value) & 0xffff;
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
