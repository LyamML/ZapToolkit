import { foldCharacter } from '../../shared/TextFold';

/**
 * Looks for texts in raw bytes, whatever way a PDF may have written them (spec § 6, point 2):
 * one byte per character (WinAnsi, Latin-1, PDFDocEncoding), UTF-16BE (with or without its
 * byte order mark, at either alignment), and inside `<…>` hexadecimal strings. Case, accents
 * and kinds of spaces are ignored, as in the search of the page.
 */

/** PDFDocEncoding where it differs from Windows-1252 (ISO 32000-1, Annex D). */
const PDF_DOC: Readonly<Record<number, number>> = {
  0x18: 0x02d8,
  0x19: 0x02c7,
  0x1a: 0x02c6,
  0x1b: 0x02d9,
  0x1c: 0x02dd,
  0x1d: 0x02db,
  0x1e: 0x02da,
  0x1f: 0x02dc,
  0x80: 0x2022,
  0x81: 0x2020,
  0x82: 0x2021,
  0x83: 0x2026,
  0x84: 0x2014,
  0x85: 0x2013,
  0x86: 0x0192,
  0x87: 0x2044,
  0x88: 0x2039,
  0x89: 0x203a,
  0x8a: 0x2212,
  0x8b: 0x2030,
  0x8c: 0x201e,
  0x8d: 0x201c,
  0x8e: 0x201d,
  0x8f: 0x2018,
  0x90: 0x2019,
  0x91: 0x201a,
  0x92: 0x2122,
  0x93: 0xfb01,
  0x94: 0xfb02,
  0x95: 0x0141,
  0x96: 0x0152,
  0x97: 0x0160,
  0x98: 0x0178,
  0x99: 0x017d,
  0x9a: 0x0131,
  0x9b: 0x0142,
  0x9c: 0x0153,
  0x9d: 0x0161,
  0x9e: 0x017e,
  0xa0: 0x20ac,
};

/** A code unit folded: zero, one or several units ("œ" gives "oe"). Surrogates stay as they are. */
function foldUnit(code: number): string {
  if (code >= 0xd800 && code <= 0xdfff) {
    return String.fromCharCode(code);
  }
  return foldCharacter(String.fromCharCode(code));
}

function singleByteTable(decode: (byte: number) => number): readonly string[] {
  return Array.from({ length: 256 }, (_, byte) => foldUnit(decode(byte)));
}

let tables: { readonly win: readonly string[]; readonly pdfDoc: readonly string[] } | undefined;

/** Folding tables of the two single-byte encodings, built once. */
function foldTables(): NonNullable<typeof tables> {
  if (tables === undefined) {
    const windows = new TextDecoder('windows-1252');
    tables = {
      win: singleByteTable((byte) => windows.decode(Uint8Array.of(byte)).charCodeAt(0)),
      pdfDoc: singleByteTable((byte) => PDF_DOC[byte] ?? byte),
    };
  }
  return tables;
}

/** UTF-16 code units folded on demand, remembered: a text uses few distinct units. */
const wideUnits = new Map<number, string>();

function wideUnit(unit: number): string {
  let folded = wideUnits.get(unit);
  if (folded === undefined) {
    folded = foldUnit(unit);
    wideUnits.set(unit, folded);
  }
  return folded;
}

/** A text to look for, already folded (`foldQuery`). */
export interface Needle {
  readonly text: string;
}

export function needleOf(folded: string): Needle {
  return { text: folded };
}

/** Indexes needles by their first character, so a haystack is read once for all of them. */
function byFirst(needles: readonly Needle[]): Map<string, Needle[]> {
  const index = new Map<string, Needle[]>();
  for (const needle of needles) {
    const first = needle.text[0];
    if (first !== undefined) {
      index.set(first, [...(index.get(first) ?? []), needle]);
    }
  }
  return index;
}

/**
 * Whether the folded units read one after the other spell the needle. `unitAt(step)` gives
 * the folded unit `step` places on, `undefined` past the end of the bytes.
 */
function spells(needle: string, unitAt: (step: number) => string | undefined): boolean {
  let position = 0;
  for (let step = 0; position < needle.length; step += 1) {
    const piece = unitAt(step);
    if (piece === undefined) {
      return false;
    }
    if (needle.slice(position, position + piece.length) !== piece) {
      return false;
    }
    position += piece.length;
  }
  return true;
}

/** Reads the bytes as units of `width` bytes, each folded by `read`, and notes the needles. */
function scan(
  length: number,
  width: number,
  read: (at: number) => string | undefined,
  index: ReadonlyMap<string, readonly Needle[]>,
  found: Set<Needle>,
): void {
  for (let at = 0; at < length; at += 1) {
    const candidates = index.get(read(at)?.[0] ?? '');
    for (const needle of candidates ?? []) {
      if (!found.has(needle) && spells(needle.text, (step) => read(at + step * width))) {
        found.add(needle);
      }
    }
  }
}

function scanSingle(
  bytes: Uint8Array,
  table: readonly string[],
  index: ReadonlyMap<string, readonly Needle[]>,
  found: Set<Needle>,
): void {
  scan(
    bytes.length,
    1,
    (at) => (at < bytes.length ? table[bytes[at] ?? 0] : undefined),
    index,
    found,
  );
}

function scanWide(
  bytes: Uint8Array,
  index: ReadonlyMap<string, readonly Needle[]>,
  found: Set<Needle>,
): void {
  const read = (at: number): string | undefined =>
    at + 1 < bytes.length ? wideUnit(((bytes[at] ?? 0) << 8) | (bytes[at + 1] ?? 0)) : undefined;
  scan(bytes.length, 2, read, index, found);
}

const LESS = 0x3c;
const GREATER = 0x3e;
const OPEN = 0x28;
const CLOSE = 0x29;
const BACKSLASH = 0x5c;
const PERCENT = 0x25;

function isHexDigit(byte: number): boolean {
  return (
    (byte >= 0x30 && byte <= 0x39) ||
    (byte >= 0x41 && byte <= 0x46) ||
    (byte >= 0x61 && byte <= 0x66)
  );
}

function isWhite(byte: number): boolean {
  return (
    byte === 0x20 || byte === 0x0a || byte === 0x0d || byte === 0x09 || byte === 0x0c || byte === 0
  );
}

function hexValue(byte: number): number {
  return byte <= 0x39 ? byte - 0x30 : (byte | 0x20) - 0x57;
}

/**
 * The `<…>` string starting at `at` (on its `<`): its bytes and the index of its `>`.
 * `undefined` for a dictionary (`<<`) or anything that is not hexadecimal.
 */
function readHex(bytes: Uint8Array, at: number): { bytes: Uint8Array; end: number } | undefined {
  const digits: number[] = [];
  let end = at + 1;
  for (; end < bytes.length && bytes[end] !== GREATER; end += 1) {
    const byte = bytes[end] ?? 0;
    if (isHexDigit(byte)) {
      digits.push(hexValue(byte));
    } else if (!isWhite(byte)) {
      return undefined;
    }
  }
  if (bytes[end] !== GREATER || digits.length < 2) {
    return undefined;
  }
  const decoded = new Uint8Array(Math.ceil(digits.length / 2));
  for (let index = 0; index < decoded.length; index += 1) {
    decoded[index] = ((digits[index * 2] ?? 0) << 4) | (digits[index * 2 + 1] ?? 0);
  }
  return { bytes: decoded, end };
}

/** The bytes of every `<…>` hexadecimal string (dictionaries `<<` are skipped). */
export function hexStrings(bytes: Uint8Array): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let at = bytes.indexOf(LESS); at >= 0; at = bytes.indexOf(LESS, at + 1)) {
    if (bytes[at + 1] === LESS || bytes[at - 1] === LESS) {
      continue;
    }
    const hex = readHex(bytes, at);
    if (hex !== undefined) {
      out.push(hex.bytes);
      at = hex.end;
    }
  }
  return out;
}

const ESCAPES: Readonly<Record<number, number>> = {
  0x6e: 0x0a, // n
  0x72: 0x0d, // r
  0x74: 0x09, // t
  0x62: 0x08, // b
  0x66: 0x0c, // f
};

/** The literal string starting at `at` (on its `(`), escapes decoded, and where it ends. */
function readLiteral(bytes: Uint8Array, at: number): { bytes: Uint8Array; end: number } {
  const out: number[] = [];
  let depth = 1;
  let index = at + 1;
  for (; index < bytes.length; index += 1) {
    const byte = bytes[index] ?? 0;
    if (byte === BACKSLASH) {
      index += 1;
      const next = bytes[index] ?? 0;
      if (next >= 0x30 && next <= 0x37) {
        let value = 0;
        let digits = 0;
        for (
          ;
          digits < 3 && (bytes[index] ?? 0) >= 0x30 && (bytes[index] ?? 0) <= 0x37;
          digits += 1
        ) {
          value = value * 8 + (bytes[index] ?? 0) - 0x30;
          index += 1;
        }
        index -= 1;
        out.push(value & 0xff);
      } else if (next === 0x0d || next === 0x0a) {
        // A line continuation: the string goes on without the line break.
        if (next === 0x0d && bytes[index + 1] === 0x0a) {
          index += 1;
        }
      } else {
        out.push(ESCAPES[next] ?? next);
      }
      continue;
    }
    if (byte === OPEN) {
      depth += 1;
    } else if (byte === CLOSE) {
      depth -= 1;
      if (depth === 0) {
        break;
      }
    }
    out.push(byte);
  }
  return { bytes: Uint8Array.from(out), end: index };
}

const STREAM = new TextEncoder().encode('stream');
const END_STREAM = new TextEncoder().encode('endstream');

function startsWith(bytes: Uint8Array, at: number, word: Uint8Array): boolean {
  return word.every((byte, offset) => bytes[at + offset] === byte);
}

/** Where a stream body starting with the keyword at `at` ends; `undefined` when it is none. */
function streamBodyEnd(bytes: Uint8Array, at: number): number | undefined {
  const before = bytes[at - 1];
  if (
    !startsWith(bytes, at, STREAM) ||
    (before !== undefined && !isWhite(before) && before !== GREATER)
  ) {
    return undefined;
  }
  const after = bytes[at + STREAM.length];
  if (after !== 0x0a && after !== 0x0d) {
    return undefined;
  }
  for (
    let next = bytes.indexOf(0x65, at + STREAM.length);
    next >= 0;
    next = bytes.indexOf(0x65, next + 1)
  ) {
    if (startsWith(bytes, next, END_STREAM)) {
      return next + END_STREAM.length;
    }
  }
  return bytes.length;
}

/**
 * The strings and comments of a file's syntax, outside the bodies of its streams (spec § 6,
 * point 2, raw bytes): literal strings with their escapes decoded, hexadecimal strings,
 * comments. Numbers, names and keywords are left out, so a hidden "1654" is not mistaken for
 * the width of an image. The streams are searched once decoded, one by one.
 */
export function syntaxStrings(bytes: Uint8Array): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let at = 0; at < bytes.length; at += 1) {
    const byte = bytes[at] ?? 0;
    if (byte === PERCENT) {
      let end = at + 1;
      while (end < bytes.length && bytes[end] !== 0x0a && bytes[end] !== 0x0d) {
        end += 1;
      }
      out.push(bytes.slice(at + 1, end));
      at = end;
    } else if (byte === OPEN) {
      const literal = readLiteral(bytes, at);
      out.push(literal.bytes);
      at = literal.end;
    } else if (byte === LESS) {
      if (bytes[at + 1] === LESS) {
        at += 1;
        continue;
      }
      const hex = readHex(bytes, at);
      if (hex !== undefined) {
        out.push(hex.bytes);
        at = hex.end;
      }
    } else if (byte === 0x73) {
      const end = streamBodyEnd(bytes, at);
      if (end !== undefined) {
        at = end - 1;
      }
    }
  }
  return out;
}

/**
 * The needles found in some bytes, in any of the encodings above, hexadecimal strings
 * included. Each haystack is read a few times in all, whatever the number of needles.
 */
export function findNeedles(bytes: Uint8Array, needles: readonly Needle[]): Set<Needle> {
  const found = new Set<Needle>();
  if (needles.length === 0 || bytes.length === 0) {
    return found;
  }
  const { win, pdfDoc } = foldTables();
  const index = byFirst(needles);
  const haystacks = [bytes, ...hexStrings(bytes)];
  for (const haystack of haystacks) {
    scanSingle(haystack, win, index, found);
    scanSingle(haystack, pdfDoc, index, found);
    scanWide(haystack, index, found);
    if (found.size === needles.length) {
      break;
    }
  }
  return found;
}

/** Whether a byte sequence appears as is (character codes of a font, spec § 6, point 2). */
export function containsBytes(haystack: Uint8Array, needle: Uint8Array): boolean {
  const first = needle[0];
  if (first === undefined) {
    return false;
  }
  for (let at = haystack.indexOf(first); at >= 0; at = haystack.indexOf(first, at + 1)) {
    let offset = 1;
    while (offset < needle.length && haystack[at + offset] === needle[offset]) {
      offset += 1;
    }
    if (offset === needle.length) {
      return true;
    }
  }
  return false;
}
