import { faultAt } from './Codec';
import type { CodecFault } from './EncodingTypes';

const HEX = /^[0-9a-f]{2}$/i;

/**
 * Percent coding (RFC 3986 § 2.1), read by Zap: from `start`, each `%` must be followed by two hexadecimal
 * digits, checked before anything is decoded so the fault has a place (spec E2). The other
 * characters stand for their UTF-8 bytes.
 */
export const Percent = {
  decode(
    text: string,
    plusIsSpace: boolean,
    start = 0,
  ): { readonly bytes: Uint8Array } | CodecFault {
    const encoder = new TextEncoder();
    const parts: Uint8Array[] = [];
    const escaped: number[] = [];
    let run = '';
    const flushRun = (): void => {
      if (run !== '') parts.push(encoder.encode(run));
      run = '';
    };
    const flushEscaped = (): void => {
      if (escaped.length > 0) parts.push(Uint8Array.from(escaped));
      escaped.length = 0;
    };
    for (let offset = start; offset < text.length; offset += 1) {
      const char = text.charAt(offset);
      if (char === '%') {
        const digits = text.slice(offset + 1, offset + 3);
        if (!HEX.test(digits)) {
          const value = `%${Array.from(text.slice(offset + 1, offset + 5))
            .slice(0, 2)
            .join('')}`;
          return faultAt(text, { code: 'bad-escape', offset, value });
        }
        flushRun();
        escaped.push(Number.parseInt(digits, 16));
        offset += 2;
        continue;
      }
      flushEscaped();
      run += plusIsSpace && char === '+' ? ' ' : char;
    }
    flushRun();
    flushEscaped();
    const size = parts.reduce((total, part) => total + part.length, 0);
    const bytes = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      bytes.set(part, at);
      at += part.length;
    }
    return { bytes };
  },
};
