/**
 * Small readers shared by the codings, all on UTF-16 codes rather than one-character strings
 * or regular expressions per character: a 10 MB input is read in a fraction of a second.
 */

/** Whether a UTF-16 unit is white space, as `\s` in a regular expression says it. */
export function isWhiteSpace(code: number): boolean {
  if (code === 0x20 || (code >= 0x09 && code <= 0x0d)) return true;
  if (code < 0xa0) return false;
  return (
    code === 0xa0 ||
    code === 0x1680 ||
    (code >= 0x2000 && code <= 0x200a) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x202f ||
    code === 0x205f ||
    code === 0x3000 ||
    code === 0xfeff
  );
}

const HEX_VALUES = new Int8Array(128).fill(-1);
for (let digit = 0; digit < 16; digit += 1) {
  const char = digit.toString(16);
  HEX_VALUES[char.charCodeAt(0)] = digit;
  HEX_VALUES[char.toUpperCase().charCodeAt(0)] = digit;
}

/** The value of a hexadecimal digit (either case), or -1; past the end of a text too. */
export function hexValue(code: number): number {
  return code < 128 ? (HEX_VALUES[code] ?? -1) : -1;
}

/** The value of two hexadecimal digits at `at`, or -1. */
export function hexPair(text: string, at: number): number {
  const high = hexValue(text.charCodeAt(at));
  const low = hexValue(text.charCodeAt(at + 1));
  return high < 0 || low < 0 ? -1 : high * 16 + low;
}

const ascii = new TextDecoder();

/** ASCII codes written in an array, as a text: one call instead of millions of `+=`. */
export function asciiText(codes: Uint8Array): string {
  return ascii.decode(codes);
}

/**
 * Strings from a table, one per byte, joined by a separator: built by blocks so a 10 MB file
 * never makes ten million small strings at once.
 */
export function joinBytes(bytes: Uint8Array, table: readonly string[], separator: string): string {
  const block = 65_536;
  const parts: string[] = [];
  for (let start = 0; start < bytes.length; start += block) {
    const end = Math.min(bytes.length, start + block);
    const piece = new Array<string>(end - start);
    for (let index = start; index < end; index += 1)
      piece[index - start] = table[bytes[index] ?? 0] ?? '';
    parts.push(piece.join(separator));
  }
  return parts.join(separator);
}

const LONE_SURROGATE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;

/** The text with each half surrogate alone turned into U+FFFD, and how many there were. */
export function wellFormed(text: string): { readonly text: string; readonly lone: number } {
  let lone = 0;
  const fixed = text.replace(LONE_SURROGATE, () => {
    lone += 1;
    return '\ufffd';
  });
  return { text: fixed, lone };
}
