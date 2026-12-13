import type { DetectedFile } from './FileSignature';

const MB = 1024 * 1024;

/**
 * Limits of the encoder (spec § 4). The size of an input is checked before any work; the
 * size of an output before it is written, or while it is, without ever giving a part of it.
 * The time limit stops the worker itself (`EncodingWorkerClient`).
 */
export const ENCODING_LIMITS = {
  /** A text, in UTF-8 bytes (E4). */
  maxTextBytes: 10 * MB,
  /** A file of the File tab (E5). */
  maxFileBytes: 20 * MB,
  /** The result, in characters or bytes (E6). */
  maxOutput: 50 * MB,
  /** Pixels of a decoded image shown in the preview (E7, D-050). */
  maxPreviewPixels: 50_000_000,
  /** One computation, then the worker is stopped (E9). */
  timeoutMs: 5_000,
} as const;

/** The eleven codings of the list, in its order (spec 1, « Formats de la liste »). */
export const CODEC_IDS = [
  'base64',
  'base32',
  'hex',
  'binary',
  'octal',
  'decimal',
  'code-points',
  'escapes',
  'url',
  'html',
  'rot13',
] as const;

export type CodecId = (typeof CODEC_IDS)[number];

export function isCodecId(value: unknown): value is CodecId {
  return typeof value === 'string' && (CODEC_IDS as readonly string[]).includes(value);
}

/** The groups of the list (`<optgroup>`). */
export type CodecGroup = 'bytes' | 'characters' | 'web' | 'letters';

export const CODEC_GROUPS: Readonly<Record<CodecGroup, readonly CodecId[]>> = {
  bytes: ['base64', 'base32', 'hex', 'binary', 'octal', 'decimal'],
  characters: ['code-points', 'escapes'],
  web: ['url', 'html'],
  letters: ['rot13'],
};

/** Codings that work on the UTF-8 bytes of a text (`ByteCodec`). */
export function isByteCodec(codec: CodecId): boolean {
  return CODEC_GROUPS.bytes.includes(codec);
}

export type Direction = 'encode' | 'decode';

/** How bytes or code points are set apart in the output. */
export type Separator = 'space' | 'none' | 'comma' | 'line';

export const SEPARATORS: readonly Separator[] = ['space', 'none', 'comma', 'line'];

/**
 * The separators a coding offers: all of them, but « none » for decimal bytes, whose groups
 * have no fixed width (`1 2` and `12` would read alike, so the way back would not be exact).
 */
export function separatorsOf(codec: CodecId): readonly Separator[] {
  return codec === 'decimal' ? SEPARATORS.filter((separator) => separator !== 'none') : SEPARATORS;
}

export interface Base64Options {
  /** base64url: `-` and `_`, no `=` (RFC 4648 § 5). */
  readonly urlSafe: boolean;
  /** File tab only: `data:<type>;base64,` before the Base64. */
  readonly dataUri: boolean;
}

export interface RadixOptions {
  readonly separator: Separator;
}

export interface HexOptions extends RadixOptions {
  readonly upper: boolean;
}

export type EscapeStyle = 'u4' | 'braces';

export interface EscapeOptions {
  /** `\uXXXX` (JSON, Java) or `\u{…}` (JavaScript). */
  readonly style: EscapeStyle;
}

export type UrlMode = 'component' | 'uri' | 'form';

export interface UrlOptions {
  readonly mode: UrlMode;
  /** Decoding: `+` is a space (forms). */
  readonly plusIsSpace: boolean;
}

export interface HtmlOptions {
  /** `"` and `'` as entities too. */
  readonly quotes: boolean;
  /** Every character past ASCII as `&#x…;`. */
  readonly nonAscii: boolean;
}

/** A coding without options. */
export type NoOptions = Readonly<Record<string, never>>;

export interface CodecOptionsById {
  readonly base64: Base64Options;
  readonly base32: NoOptions;
  readonly hex: HexOptions;
  readonly binary: RadixOptions;
  readonly octal: RadixOptions;
  readonly decimal: RadixOptions;
  readonly 'code-points': RadixOptions;
  readonly escapes: EscapeOptions;
  readonly url: UrlOptions;
  readonly html: HtmlOptions;
  readonly rot13: NoOptions;
}

export const DEFAULT_OPTIONS: CodecOptionsById = {
  base64: { urlSafe: false, dataUri: false },
  base32: {},
  hex: { separator: 'space', upper: false },
  binary: { separator: 'space' },
  octal: { separator: 'space' },
  decimal: { separator: 'space' },
  'code-points': { separator: 'space' },
  escapes: { style: 'u4' },
  url: { mode: 'component', plusIsSpace: true },
  html: { quotes: true, nonAscii: false },
  rot13: {},
};

/**
 * Why an input does not decode. `offset` is where the fault starts in the input, in UTF-16
 * units (to select it); `position` counts characters from 1, as the message says it.
 */
export type CodecFault =
  /** A character the coding does not have: `char`. */
  | {
      readonly code: 'invalid-char';
      readonly offset: number;
      readonly position: number;
      readonly char: string;
    }
  /** Base64 or Base32 cut short: the groups of 4 or 8 do not close. */
  | { readonly code: 'missing-end'; readonly offset: number; readonly position: number }
  /** Hexadecimal with an odd number of digits. */
  | { readonly code: 'odd-digits'; readonly offset: number; readonly position: number }
  /** A group of digits past the largest byte (`412`, written `max` in its base). */
  | {
      readonly code: 'byte-too-large';
      readonly offset: number;
      readonly position: number;
      readonly value: string;
      readonly max: string;
    }
  /** A code point past U+10FFFF, as written. */
  | {
      readonly code: 'beyond-unicode';
      readonly offset: number;
      readonly position: number;
      readonly value: string;
    }
  /** Half of a surrogate pair alone (`\uD83D`, `U+D83D`), as written. */
  | {
      readonly code: 'lone-half';
      readonly offset: number;
      readonly position: number;
      readonly value: string;
    }
  /** A `\u` or a `%` not followed by what it needs (`\u12`, `%zz`), as written. */
  | {
      readonly code: 'bad-escape';
      readonly offset: number;
      readonly position: number;
      readonly value: string;
    }
  /** The output would pass the limit (E6). */
  | { readonly code: 'output-too-large'; readonly limit: number }
  /** The input passes the limit (E4, E5): `bytes`, `limit`. */
  | { readonly code: 'input-too-large'; readonly bytes: number; readonly limit: number };

/** What is said next to a result, never instead of it. */
export type CodecNote =
  /** Controls, bidi marks or zero-width characters in a decoded text. */
  | { readonly code: 'invisible'; readonly count: number }
  /** Entities kept as they are (HTML, E2): the first few names. */
  | { readonly code: 'unknown-entity'; readonly names: readonly string[]; readonly count: number }
  /** A data URI in percent coding (E12). */
  | { readonly code: 'data-uri-not-base64' }
  /** The `data:` prefix announces another type than the bytes (A5). */
  /** `detected` is missing when the bytes are of no type Zap knows. */
  | {
      readonly code: 'declared-type';
      readonly declared: string;
      readonly detected: string | undefined;
    }
  /** Half surrogates of the text replaced by U+FFFD before UTF-8 (they have no bytes). */
  | { readonly code: 'lone-surrogates'; readonly count: number };

/** Sizes for the status line (spec 2.3). */
export interface CodecStats {
  /** Characters (code points) of the input text, or bytes of the input file. */
  readonly inputChars: number;
  /** UTF-8 bytes of the input text (encoding from a text). */
  readonly inputBytes: number;
  /** Characters (code points) of the output text. */
  readonly outputChars: number;
  /** Bytes of the output: the decoded bytes, or the UTF-8 of the text decoded. */
  readonly outputBytes: number;
  /** Code points read or written by the code point coding. */
  readonly codePoints?: number;
}

export type CodecResult =
  | {
      readonly kind: 'text';
      readonly text: string;
      readonly notes: readonly CodecNote[];
      readonly stats: CodecStats;
    }
  /** Decoded to bytes that are not UTF-8 text (E3): shown in hexadecimal. */
  | {
      readonly kind: 'not-utf8';
      readonly bytes: Uint8Array;
      /** The first faulty byte, from 1. */
      readonly byte: number;
      readonly hex: string;
      readonly detected: DetectedFile | undefined;
      readonly stats: CodecStats;
    }
  /** File tab, decoding: the bytes and what they are (A5). */
  | {
      readonly kind: 'file';
      readonly bytes: Uint8Array;
      readonly detected: DetectedFile | undefined;
      readonly notes: readonly CodecNote[];
      readonly stats: CodecStats;
    }
  | { readonly kind: 'fault'; readonly fault: CodecFault };

/** What the input of a codec is: a text, or the bytes of a file (Base64, File tab). */
export type CodecInput =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'bytes'; readonly bytes: Uint8Array; readonly type: string };

/** The Text or the File tab: what a decoding gives back. */
export type Target = 'text' | 'file';

export interface CodecRequest<C extends CodecId = CodecId> {
  readonly codec: C;
  readonly direction: Direction;
  readonly input: CodecInput;
  readonly options: CodecOptionsById[C];
  readonly target: Target;
}
