import { isHidden } from '../codegen/LiteralEscaper';

/** The bytes of a text, and how many half surrogates became U+FFFD on the way. */
export interface Utf8Bytes {
  readonly bytes: Uint8Array;
  readonly loneSurrogates: number;
}

export type Utf8Text =
  | { readonly ok: true; readonly text: string }
  /** `byte`: the first byte that breaks UTF-8, from 1. */
  | { readonly ok: false; readonly byte: number };

const strict = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** Whether a UTF-16 unit is half of a surrogate pair. */
export function isSurrogate(unit: number): boolean {
  return unit >= 0xd800 && unit <= 0xdfff;
}

/** Half surrogates without their other half: UTF-8 has no bytes for them. */
export function countLoneSurrogates(text: string): number {
  let count = 0;
  for (const char of text) {
    if (char.length === 1 && isSurrogate(char.charCodeAt(0))) count += 1;
  }
  return count;
}

/** Where the first byte breaking UTF-8 is (from 0), the bytes being known to be broken. */
function firstBadByte(bytes: Uint8Array): number {
  let low = 0;
  let high = bytes.length;
  // The longest prefix that decodes, cut at most 3 bytes before a character ends.
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (decodesUpTo(bytes, middle)) low = middle;
    else high = middle - 1;
  }
  // The good prefix may end inside a character: the fault is where that character starts.
  for (let back = 1; back <= 3 && low - back >= 0; back += 1) {
    const lead = bytes[low - back] ?? 0;
    if ((lead & 0xc0) !== 0x80) {
      return sequenceLength(lead) > back ? low - back : low;
    }
  }
  return low;
}

/** Bytes a UTF-8 character takes, from its first byte. */
function sequenceLength(lead: number): number {
  if (lead >= 0xf0) return 4;
  if (lead >= 0xe0) return 3;
  if (lead >= 0xc0) return 2;
  return 1;
}

/** Whether the first `length` bytes decode, a character cut at the end being allowed. */
function decodesUpTo(bytes: Uint8Array, length: number): boolean {
  const stream = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  try {
    stream.decode(bytes.subarray(0, length), { stream: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * UTF-8, read and written by the browser (spec 2.2): `TextEncoder` to write, a strict
 * `TextDecoder` to read. A text that is not UTF-8 is never shown with replacement characters:
 * the first faulty byte is found instead (E3).
 */
export const Utf8 = {
  encode(text: string): Utf8Bytes {
    return { bytes: new TextEncoder().encode(text), loneSurrogates: countLoneSurrogates(text) };
  },

  /** The size of a text in UTF-8, without writing it. */
  length(text: string): number {
    let bytes = 0;
    for (let index = 0; index < text.length; index += 1) {
      const unit = text.charCodeAt(index);
      if (unit < 0x80) bytes += 1;
      else if (unit < 0x800) bytes += 2;
      else if (unit >= 0xd800 && unit <= 0xdbff && isLow(text.charCodeAt(index + 1))) {
        bytes += 4;
        index += 1;
      } else bytes += 3;
    }
    return bytes;
  },

  decodeStrict(bytes: Uint8Array): Utf8Text {
    try {
      return { ok: true, text: strict.decode(bytes) };
    } catch {
      return { ok: false, byte: firstBadByte(bytes) + 1 };
    }
  },
};

function isLow(unit: number): boolean {
  return unit >= 0xdc00 && unit <= 0xdfff;
}

/** Characters counted as the user sees them: code points, not UTF-16 units. */
export function countCodePoints(text: string): number {
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index);
    if (unit >= 0xd800 && unit <= 0xdbff && isLow(text.charCodeAt(index + 1))) index += 1;
    count += 1;
  }
  return count;
}

/** The position of a UTF-16 offset, in characters from 1 (an emoji counts once). */
export function positionOf(text: string, offset: number): number {
  return countCodePoints(text.slice(0, offset)) + 1;
}

/** Line breaks and tabs are part of a text; the other invisible characters are noted. */
const LAYOUT = new Set(['\n', '\r', '\t']);
const SPACE = /^\p{Zs}$/u;

/**
 * Whether a character is invisible in a way that can mislead (« Trojan Source », spec § 5):
 * controls, bidi marks, zero-width and other blank characters. Spaces of every kind are
 * left out: a no-break space in a French text is not a trap.
 */
export function isInvisible(char: string): boolean {
  return !LAYOUT.has(char) && !SPACE.test(char) && isHidden(char);
}

const invisibleByCode = new Map<number, boolean>();

/** How many such characters a text holds: printable ASCII skipped, each other code read once. */
export function countInvisible(text: string): number {
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index);
    if ((unit >= 0x20 && unit < 0x7f) || unit === 0x0a || unit === 0x0d || unit === 0x09) continue;
    let code = unit;
    if (unit >= 0xd800 && unit <= 0xdbff && isLow(text.charCodeAt(index + 1))) {
      code = text.codePointAt(index) ?? unit;
      index += 1;
    }
    let hidden = invisibleByCode.get(code);
    if (hidden === undefined) {
      hidden = isInvisible(String.fromCodePoint(code));
      invisibleByCode.set(code, hidden);
    }
    if (hidden) count += 1;
  }
  return count;
}
