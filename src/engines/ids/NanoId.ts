import type { UniformPicker } from '../random/UniformPicker';

/** The alphabets offered, the first being Nano ID's own (A–Z, a–z, 0–9, `_` and `-`). */
export const NANOID_ALPHABETS = {
  'url-safe': 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict',
  alphanumeric: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz',
  lowercase: '0123456789abcdefghijklmnopqrstuvwxyz',
  hex: '0123456789abcdef',
  numbers: '0123456789',
  /** Without 0 O o 1 I l i 2 Z z 5 S s u v w and the like (nanoid-dictionary). */
  'no-lookalikes': '346789ABCDEFGHJKLMNPQRTUVWXYabcdefghijkmnpqrtwxyz',
} as const;

export type NanoIdAlphabetName = keyof typeof NANOID_ALPHABETS | 'custom';

export const NANOID_LENGTH = { min: 2, max: 128, default: 21 } as const;

/** Bounds of a custom alphabet, in distinct characters. */
export const CUSTOM_ALPHABET = { min: 2, max: 256 } as const;

export interface NanoIdOptions {
  readonly length: number;
  readonly alphabet: NanoIdAlphabetName;
  /** The characters of the custom alphabet, as typed. */
  readonly custom: string;
}

export const DEFAULT_NANOID_OPTIONS: NanoIdOptions = {
  length: NANOID_LENGTH.default,
  alphabet: 'url-safe',
  custom: '',
};

export type NanoIdIssue = 'alphabet-too-small';

/**
 * The characters of a custom alphabet: each one once, in the order typed, without spaces or
 * invisible characters, at most 256. A character is a code point, so `é` or `😀` count once.
 */
export function cleanAlphabet(text: string): string[] {
  const kept = new Set<string>();
  for (const char of text) {
    if (kept.size === CUSTOM_ALPHABET.max) break;
    if (!/[\p{White_Space}\p{C}\p{Default_Ignorable_Code_Point}]/u.test(char)) {
      kept.add(char);
    }
  }
  return [...kept];
}

/** The characters an ID is made of. */
export function alphabetOf(options: NanoIdOptions): readonly string[] {
  return options.alphabet === 'custom'
    ? cleanAlphabet(options.custom)
    : Array.from(NANOID_ALPHABETS[options.alphabet]);
}

/** What keeps these options from making an ID; none when they can. */
export function nanoIdIssues(options: NanoIdOptions): readonly NanoIdIssue[] {
  return alphabetOf(options).length < CUSTOM_ALPHABET.min ? ['alphabet-too-small'] : [];
}

/** Random bits of one ID: length × log2(alphabet size). */
export function nanoIdBits(options: NanoIdOptions): number {
  const size = alphabetOf(options).length;
  return size < 2 ? 0 : options.length * Math.log2(size);
}

/**
 * Nano IDs: each character drawn from the alphabet with the same chance, without the modulo
 * bias, whatever the size of the alphabet.
 */
export class NanoIdGenerator {
  readonly #picker: UniformPicker;

  constructor(picker: UniformPicker) {
    this.#picker = picker;
  }

  next(options: NanoIdOptions): string {
    const alphabet = alphabetOf(options);
    if (alphabet.length < CUSTOM_ALPHABET.min) {
      throw new RangeError('A Nano ID alphabet needs at least two characters');
    }
    let id = '';
    for (let i = 0; i < options.length; i++) {
      id += this.#picker.pick(alphabet);
    }
    return id;
  }
}
