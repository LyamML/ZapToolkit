/** The four kinds of characters a password can be asked to contain. */
export type CharKind = 'lower' | 'upper' | 'digit' | 'symbol';

/** In the order of the settings, also the order of the inclusion-exclusion terms. */
export const CHAR_KINDS: readonly CharKind[] = ['lower', 'upper', 'digit', 'symbol'];

/** 25 symbols most sites accept: no quotes, backslash, angle brackets, bar or space (spec A1). */
export const DEFAULT_SYMBOLS = '!#$%&()*+,-./:;=?@[]^_{}~';

/** Characters easy to mistake for one another (spec A1). */
export const AMBIGUOUS = 'Il1O0';

/** Most characters a custom symbol or exclusion field keeps (spec § 3). */
export const MAX_CUSTOM_CHARACTERS = 64;

const RANGES: Readonly<Record<Exclude<CharKind, 'symbol'>, readonly [number, number]>> = {
  lower: [0x61, 0x7a],
  upper: [0x41, 0x5a],
  digit: [0x30, 0x39],
};

function fromRange([first, last]: readonly [number, number]): string[] {
  return Array.from({ length: last - first + 1 }, (_, i) => String.fromCharCode(first + i));
}

/** Printable ASCII but space (0x21–0x7E): nothing invisible, nothing Unicode (spec § 3). */
export function isPrintableAscii(char: string): boolean {
  const code = char.charCodeAt(0);
  return char.length === 1 && code >= 0x21 && code <= 0x7e;
}

/**
 * What a "symbols" or "exclude" field keeps of a user's text: printable ASCII only,
 * each character once, in the order typed, at most 64 characters.
 */
export function cleanCharacters(text: string): string {
  const kept = new Set<string>();
  for (const char of text) {
    if (kept.size === MAX_CUSTOM_CHARACTERS) {
      break;
    }
    if (isPrintableAscii(char)) {
      kept.add(char);
    }
  }
  return [...kept].join('');
}

/** The kind of a printable ASCII character: letters and digits by range, the rest symbols. */
export function kindOf(char: string): CharKind {
  for (const kind of ['lower', 'upper', 'digit'] as const) {
    const [first, last] = RANGES[kind];
    const code = char.charCodeAt(0);
    if (code >= first && code <= last) {
      return kind;
    }
  }
  return 'symbol';
}

/** The characters of one kind a password may draw from. */
export class CharacterSet {
  readonly kind: CharKind;
  readonly chars: readonly string[];

  constructor(kind: CharKind, chars: readonly string[]) {
    this.kind = kind;
    this.chars = Object.freeze([...chars]);
  }

  /** The full set of a kind; symbols come from the user's list, letters from their range. */
  static of(kind: CharKind, symbols: string = DEFAULT_SYMBOLS): CharacterSet {
    if (kind === 'symbol') {
      return new CharacterSet(
        kind,
        Array.from(cleanCharacters(symbols)).filter((char) => kindOf(char) === 'symbol'),
      );
    }
    return new CharacterSet(kind, fromRange(RANGES[kind]));
  }

  /** The same set without the given characters. */
  without(removed: ReadonlySet<string>): CharacterSet {
    return new CharacterSet(
      this.kind,
      this.chars.filter((char) => !removed.has(char)),
    );
  }

  size(): number {
    return this.chars.length;
  }
}
