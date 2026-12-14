import { captureGroupsOf } from './RegexGroups';

export type ClassEscape = 'digit' | 'not-digit' | 'word' | 'not-word' | 'space' | 'not-space';

export type SpecialChar =
  | 'newline'
  | 'carriage-return'
  | 'tab'
  | 'vertical-tab'
  | 'form-feed'
  | 'null'
  | 'backspace'
  | 'control';

export type GroupKind =
  | 'capture'
  | 'non-capture'
  | 'lookahead'
  | 'negative-lookahead'
  | 'lookbehind'
  | 'negative-lookbehind'
  | 'modifiers';

/** What a character class takes, one item at a time. */
export type ClassItem =
  | { readonly kind: 'char'; readonly char: string }
  | { readonly kind: 'range'; readonly from: string; readonly to: string }
  | { readonly kind: 'class-escape'; readonly class: ClassEscape }
  | { readonly kind: 'special'; readonly name: SpecialChar; readonly code: number }
  | { readonly kind: 'property'; readonly negated: boolean; readonly property: string };

/** One piece of a pattern, as the page explains it. */
export type ExplainNode =
  | { readonly kind: 'literal'; readonly text: string }
  | { readonly kind: 'any'; readonly dotAll: boolean }
  | { readonly kind: 'start'; readonly multiline: boolean }
  | { readonly kind: 'end'; readonly multiline: boolean }
  | { readonly kind: 'word-boundary' }
  | { readonly kind: 'not-word-boundary' }
  | { readonly kind: 'class-escape'; readonly class: ClassEscape }
  | { readonly kind: 'special'; readonly name: SpecialChar; readonly code: number }
  | { readonly kind: 'code-point'; readonly char: string; readonly code: number }
  | { readonly kind: 'property'; readonly negated: boolean; readonly property: string }
  /** `items` is `null` for a set of the v flag, which can nest and combine other sets. */
  | {
      readonly kind: 'class';
      readonly negated: boolean;
      readonly items: readonly ClassItem[] | null;
    }
  | {
      readonly kind: 'group';
      readonly group: GroupKind;
      readonly number?: number;
      readonly name?: string;
      readonly add?: string;
      readonly remove?: string;
    }
  /** `max` is `null` for no limit. */
  | {
      readonly kind: 'quantifier';
      readonly min: number;
      readonly max: number | null;
      readonly lazy: boolean;
    }
  | { readonly kind: 'alternation' }
  | { readonly kind: 'backreference'; readonly number?: number; readonly name?: string };

/** A piece of the pattern: where it is, how deep in groups, and what it does. */
export interface ExplainToken {
  readonly start: number;
  readonly end: number;
  readonly depth: number;
  readonly node: ExplainNode;
}

const CLASS_ESCAPES: Readonly<Record<string, ClassEscape>> = {
  d: 'digit',
  D: 'not-digit',
  w: 'word',
  W: 'not-word',
  s: 'space',
  S: 'not-space',
};

const SPECIALS: Readonly<Record<string, readonly [SpecialChar, number]>> = {
  n: ['newline', 10],
  r: ['carriage-return', 13],
  t: ['tab', 9],
  v: ['vertical-tab', 11],
  f: ['form-feed', 12],
};

const QUANTIFIER = /^(?:([*+?])|\{(\d+)(?:(,)(\d*))?\})(\??)/;

/** A single character an escape or a class item stands for, or what else it is. */
type Atom =
  | { readonly kind: 'char'; readonly char: string; readonly escaped: boolean }
  | Exclude<ClassItem, { readonly kind: 'char' } | { readonly kind: 'range' }>
  | { readonly kind: 'code-point'; readonly char: string; readonly code: number }
  | { readonly kind: 'boundary'; readonly negated: boolean }
  | { readonly kind: 'backreference'; readonly number?: number; readonly name?: string };

/** Reads a valid pattern from left to right, one piece at a time. */
class PatternReader {
  readonly #source: string;
  readonly #unicode: boolean;
  readonly #sets: boolean;
  readonly #multiline: boolean;
  readonly #dotAll: boolean;
  readonly #groupCount: number;
  readonly #named: boolean;
  readonly #tokens: ExplainToken[] = [];
  #at = 0;
  #depth = 0;
  #groupNumber = 0;

  constructor(source: string, flags: string) {
    this.#source = source;
    this.#sets = flags.includes('v');
    this.#unicode = this.#sets || flags.includes('u');
    this.#multiline = flags.includes('m');
    this.#dotAll = flags.includes('s');
    const groups = captureGroupsOf(source, flags);
    this.#groupCount = groups.length;
    this.#named = groups.some((group) => group.name !== undefined);
  }

  read(): readonly ExplainToken[] {
    const source = this.#source;
    while (this.#at < source.length) {
      const start = this.#at;
      const char = source[start] ?? '';
      if (char === ')') {
        this.#at += 1;
        this.#depth = Math.max(0, this.#depth - 1);
      } else if (char === '(') {
        this.#readGroup();
      } else if (char === '|') {
        this.#at += 1;
        this.#push(start, { kind: 'alternation' });
      } else if (char === '^' || char === '$') {
        this.#at += 1;
        this.#push(start, { kind: char === '^' ? 'start' : 'end', multiline: this.#multiline });
      } else if (char === '.') {
        this.#at += 1;
        this.#push(start, { kind: 'any', dotAll: this.#dotAll });
      } else if (char === '[') {
        this.#readClass();
      } else if (this.#quantifierAt(start)) {
        this.#readQuantifier();
      } else {
        this.#readAtom();
      }
    }
    return this.#tokens;
  }

  #push(start: number, node: ExplainNode): void {
    this.#tokens.push({ start, end: this.#at, depth: this.#depth, node });
  }

  /** A quantifier starts here; a brace that is not one is plain text without u. */
  #quantifierAt(at: number): boolean {
    const char = this.#source[at];
    if (char === '*' || char === '+' || char === '?') return true;
    return char === '{' && QUANTIFIER.test(this.#source.slice(at));
  }

  #readQuantifier(): void {
    const start = this.#at;
    const found = QUANTIFIER.exec(this.#source.slice(start));
    if (found === null) return;
    this.#at += found[0].length;
    const [, symbol, min, comma, max, lazy] = found;
    let range: readonly [number, number | null];
    if (symbol === '*') range = [0, null];
    else if (symbol === '+') range = [1, null];
    else if (symbol === '?') range = [0, 1];
    else {
      const low = Number(min);
      range = [low, comma === undefined ? low : max === '' ? null : Number(max)];
    }
    this.#push(start, { kind: 'quantifier', min: range[0], max: range[1], lazy: lazy === '?' });
  }

  #readGroup(): void {
    const start = this.#at;
    const rest = this.#source.slice(start);
    let node: ExplainNode;
    let length: number;
    const named = /^\(\?<(?![=!])([^>]*)>/.exec(rest);
    const modifiers = /^\(\?([a-z]*)(?:-([a-z]*))?:/.exec(rest);
    if (!rest.startsWith('(?')) {
      this.#groupNumber += 1;
      node = { kind: 'group', group: 'capture', number: this.#groupNumber };
      length = 1;
    } else if (named !== null) {
      this.#groupNumber += 1;
      const name = captureGroupsOf(named[0], '')[0]?.name ?? named[1] ?? '';
      node = { kind: 'group', group: 'capture', number: this.#groupNumber, name };
      length = named[0].length;
    } else if (rest.startsWith('(?:')) {
      node = { kind: 'group', group: 'non-capture' };
      length = 3;
    } else if (rest.startsWith('(?=') || rest.startsWith('(?!')) {
      node = { kind: 'group', group: rest[2] === '=' ? 'lookahead' : 'negative-lookahead' };
      length = 3;
    } else if (rest.startsWith('(?<=') || rest.startsWith('(?<!')) {
      node = { kind: 'group', group: rest[3] === '=' ? 'lookbehind' : 'negative-lookbehind' };
      length = 4;
    } else {
      const [all, add = '', remove = ''] = modifiers ?? ['(?:'];
      node = { kind: 'group', group: 'modifiers', add, remove };
      length = all.length;
    }
    this.#at += length;
    this.#push(start, node);
    this.#depth += 1;
  }

  #readClass(): void {
    const start = this.#at;
    this.#at += 1;
    const negated = this.#source[this.#at] === '^';
    if (negated) this.#at += 1;
    if (this.#sets) {
      this.#skipSet();
      this.#push(start, { kind: 'class', negated, items: null });
      return;
    }
    const items: ClassItem[] = [];
    while (this.#at < this.#source.length && this.#source[this.#at] !== ']') {
      const from = this.#classAtom();
      const dash = this.#source[this.#at] === '-' && this.#source[this.#at + 1] !== ']';
      if (dash && from.kind === 'char' && this.#at + 1 < this.#source.length) {
        const mark = this.#at;
        this.#at += 1;
        const to = this.#classAtom();
        if (to.kind === 'char') {
          items.push({ kind: 'range', from: from.char, to: to.char });
          continue;
        }
        // Without u, `[a-\d]` is a, a dash and the digits.
        this.#at = mark;
      }
      items.push(from.kind === 'char' ? { kind: 'char', char: from.char } : from);
    }
    this.#at += 1;
    this.#push(start, { kind: 'class', negated, items });
  }

  /** Steps over a set of the v flag, nested sets and `\q{…}` strings included. */
  #skipSet(): void {
    let depth = 1;
    while (this.#at < this.#source.length && depth > 0) {
      const char = this.#source[this.#at];
      if (char === '\\') this.#at += 1;
      else if (char === '[') depth += 1;
      else if (char === ']') depth -= 1;
      this.#at += 1;
    }
  }

  /** One character of a class, or a class escape, or a property. */
  #classAtom(): ClassItem | { readonly kind: 'char'; readonly char: string } {
    if (this.#source[this.#at] === '\\' && this.#source[this.#at + 1] === 'b') {
      this.#at += 2;
      return { kind: 'special', name: 'backspace', code: 8 };
    }
    const atom = this.#atom(true);
    if (atom.kind === 'code-point') return { kind: 'char', char: atom.char };
    if (atom.kind === 'boundary' || atom.kind === 'backreference') {
      return { kind: 'char', char: '' };
    }
    return atom.kind === 'char' ? { kind: 'char', char: atom.char } : atom;
  }

  /** A character, an escape, or a run of plain characters. */
  #readAtom(): void {
    const start = this.#at;
    const atom = this.#atom(false);
    if (atom.kind !== 'char') {
      const node: ExplainNode =
        atom.kind === 'boundary'
          ? { kind: atom.negated ? 'not-word-boundary' : 'word-boundary' }
          : atom;
      this.#push(start, node);
      return;
    }
    // Plain characters go together, but the last one keeps its own quantifier.
    let text = atom.char;
    while (this.#at < this.#source.length && !this.#endsRun(this.#at)) {
      const mark = this.#at;
      const next = this.#atom(false);
      if (next.kind !== 'char' || this.#quantifierAt(this.#at)) {
        this.#at = mark;
        break;
      }
      text += next.char;
    }
    this.#push(start, { kind: 'literal', text });
  }

  #endsRun(at: number): boolean {
    return '()|^$.['.includes(this.#source[at] ?? '') || this.#quantifierAt(at);
  }

  /** The character or escape at the cursor, which moves past it. */
  #atom(inClass: boolean): Atom {
    const source = this.#source;
    if (source[this.#at] !== '\\') {
      const point = this.#unicode
        ? (source.codePointAt(this.#at) ?? 0)
        : source.charCodeAt(this.#at);
      const char = this.#unicode ? String.fromCodePoint(point) : (source[this.#at] ?? '');
      this.#at += char.length;
      return { kind: 'char', char, escaped: false };
    }
    const letter = source[this.#at + 1] ?? '';
    this.#at += 2;
    const classEscape = CLASS_ESCAPES[letter];
    if (classEscape !== undefined) return { kind: 'class-escape', class: classEscape };
    const special = SPECIALS[letter];
    if (special !== undefined) return { kind: 'special', name: special[0], code: special[1] };
    if (!inClass && (letter === 'b' || letter === 'B')) {
      return { kind: 'boundary', negated: letter === 'B' };
    }
    if (letter === 'c') {
      if (/[a-z]/i.test(source[this.#at] ?? '')) {
        const code = source.charCodeAt(this.#at) % 32;
        this.#at += 1;
        return { kind: 'special', name: 'control', code };
      }
      // Without u, `\c` and no letter is a backslash, then a c.
      this.#at -= 1;
      return { kind: 'char', char: '\\', escaped: false };
    }
    if (letter === 'x') {
      const hex = /^[0-9a-f]{2}/i.exec(source.slice(this.#at));
      if (hex !== null) return this.#codePoint(hex[0], 16);
    }
    if (letter === 'u') {
      const hex = /^(?:[0-9a-f]{4}|\{([0-9a-f]+)\})/i.exec(source.slice(this.#at));
      if (hex !== null && (this.#unicode || hex[1] === undefined)) {
        this.#at += hex[0].length;
        const code = Number.parseInt(hex[1] ?? hex[0], 16);
        return { kind: 'code-point', char: String.fromCodePoint(code), code };
      }
    }
    if ((letter === 'p' || letter === 'P') && this.#unicode) {
      const close = source.indexOf('}', this.#at);
      const property = source.slice(this.#at + 1, close);
      this.#at = close + 1;
      return { kind: 'property', negated: letter === 'P', property };
    }
    if (letter === 'k' && !inClass && (this.#unicode || this.#named)) {
      const close = source.indexOf('>', this.#at);
      const name = source.slice(this.#at + 1, close);
      this.#at = close + 1;
      return { kind: 'backreference', name };
    }
    if (/[0-9]/.test(letter)) return this.#digits(letter, inClass);
    // Any other escaped character stands for itself, a whole emoji included with u.
    this.#at -= 1;
    const own = this.#atom(inClass);
    return own.kind === 'char' ? { ...own, escaped: true } : own;
  }

  #codePoint(digits: string, radix: number): Atom {
    this.#at += digits.length;
    const code = Number.parseInt(digits, radix);
    return { kind: 'code-point', char: String.fromCodePoint(code), code };
  }

  /** `\0`, a back-reference, or without u an old octal escape or a plain digit. */
  #digits(first: string, inClass: boolean): Atom {
    const rest = /^\d*/.exec(this.#source.slice(this.#at))?.[0] ?? '';
    if (first === '0' && !/^[0-7]/.test(rest)) {
      return { kind: 'special', name: 'null', code: 0 };
    }
    const number = Number(first + rest);
    if (!inClass && first !== '0' && number <= this.#groupCount) {
      this.#at += rest.length;
      return { kind: 'backreference', number };
    }
    const octal = /^[0-7]{1,3}/.exec(first + rest)?.[0];
    if (octal === undefined) return { kind: 'char', char: first, escaped: true };
    // Three octal digits only up to \377.
    const digits = Number.parseInt(octal, 8) > 0o377 ? octal.slice(0, 2) : octal;
    this.#at += digits.length - 1;
    const code = Number.parseInt(digits, 8);
    return { kind: 'code-point', char: String.fromCodePoint(code), code };
  }
}

/**
 * The pieces of a valid pattern, in order, for a plain-language explanation: what each
 * one matches, and how deep in groups it sits. Closing parentheses give no piece of their
 * own. Run it on a pattern `compileRegex` accepted only.
 */
export function explainRegex(source: string, flags: string): readonly ExplainToken[] {
  return new PatternReader(source, flags).read();
}
