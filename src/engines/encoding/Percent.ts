import { faultAt } from './Codec';
import type { CodecFault } from './EncodingTypes';
import { hexPair } from './Scan';
import { Utf8 } from './Utf8';

/**
 * Percent coding (RFC 3986 § 2.1), read by Zap: from `start`, each `%` must be followed by two
 * hexadecimal digits, or the fault has a place (spec E2). The other characters stand for their
 * UTF-8 bytes. One pass, written straight into one array of bytes.
 */
export const Percent = {
  decode(
    text: string,
    plusIsSpace: boolean,
    start = 0,
  ): { readonly bytes: Uint8Array } | CodecFault {
    // Each escape gives one byte for three characters: the UTF-8 of the text is enough room.
    const out = new Uint8Array(Utf8.length(text));
    const encoder = new TextEncoder();
    let at = 0;
    let offset = start;
    while (offset < text.length) {
      const code = text.charCodeAt(offset);
      if (code === 0x25) {
        const byte = hexPair(text, offset + 1);
        if (byte < 0) {
          const value = `%${Array.from(text.slice(offset + 1, offset + 5))
            .slice(0, 2)
            .join('')}`;
          return faultAt(text, { code: 'bad-escape', offset, value });
        }
        out[at] = byte;
        at += 1;
        offset += 3;
      } else if (code < 0x80) {
        out[at] = plusIsSpace && code === 0x2b ? 0x20 : code;
        at += 1;
        offset += 1;
      } else {
        // A run past ASCII, written by the browser's UTF-8 encoder.
        let end = offset + 1;
        while (end < text.length && text.charCodeAt(end) >= 0x80) end += 1;
        at += encoder.encodeInto(text.slice(offset, end), out.subarray(at)).written;
        offset = end;
      }
    }
    return { bytes: out.slice(0, at) };
  },
};
