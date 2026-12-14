/** The flags of a JavaScript regular expression, in the order `RegExp.prototype.flags` gives. */
export const REGEX_FLAGS = ['d', 'g', 'i', 'm', 's', 'u', 'v', 'y'] as const;
export type RegexFlag = (typeof REGEX_FLAGS)[number];

/** What is wrong with a pattern, as a code the page turns into a sentence. */
export type RegexProblemCode =
  | 'bad-flags'
  | 'unicode-flags'
  | 'unterminated-group'
  | 'unmatched-paren'
  | 'nothing-to-repeat'
  | 'unterminated-class'
  | 'class-range-order'
  | 'quantifier-order'
  | 'incomplete-quantifier'
  | 'lone-bracket'
  | 'bad-group'
  | 'bad-group-name'
  | 'duplicate-group-name'
  | 'bad-reference'
  | 'bad-escape'
  | 'trailing-backslash'
  | 'bad-class'
  | 'too-large'
  | 'syntax';

export interface RegexProblem {
  readonly code: RegexProblemCode;
  /** The browser's own message, in English, for those who want the exact words. */
  readonly detail: string;
}

export type CompileResult =
  | { readonly ok: true; readonly regex: RegExp }
  | { readonly ok: false; readonly problem: RegexProblem };

/**
 * The messages of V8 (Chrome, Edge), SpiderMonkey (Firefox) and JavaScriptCore (Safari), read
 * by their words. The first that fits wins: the specific ones come before the general ones.
 */
const MESSAGES: readonly (readonly [RegExp, RegexProblemCode])[] = [
  [/invalid flags|invalid regular expression flags/i, 'bad-flags'],
  [/unterminated group|unterminated parenthetical|missing \)/i, 'unterminated-group'],
  [/unmatched '?\)'?|unmatched parenthes/i, 'unmatched-paren'],
  [/unterminated character class|missing terminating \]/i, 'unterminated-class'],
  [/range out of order|invalid range in character class/i, 'class-range-order'],
  [/numbers out of order/i, 'quantifier-order'],
  [/incomplete quantifier/i, 'incomplete-quantifier'],
  [/lone quantifier bracket|raw (brace|bracket)/i, 'lone-bracket'],
  [/nothing to repeat|invalid quantifier/i, 'nothing-to-repeat'],
  [/duplicate (capture )?group/i, 'duplicate-group-name'],
  [/invalid (capture )?group (specifier )?name/i, 'bad-group-name'],
  [/named capture referenc|named reference|invalid backreference/i, 'bad-reference'],
  [/\\ at end of pattern/i, 'trailing-backslash'],
  [/escape|property name|invalid unicode/i, 'bad-escape'],
  [/invalid group|flag group|modifier/i, 'bad-group'],
  [/character class|class set|set operation/i, 'bad-class'],
  [/too large|too big|too many/i, 'too-large'],
];

/** The problem a browser's message describes; an unknown message stays a plain syntax error. */
export function problemOf(message: string): RegexProblem {
  const found = MESSAGES.find(([words]) => words.test(message));
  return { code: found === undefined ? 'syntax' : found[1], detail: message };
}

/**
 * Compiles a pattern as the browser does, so the page tests exactly what the code will run.
 * A mistake comes back as a problem, never thrown.
 */
export function compileRegex(source: string, flags: string): CompileResult {
  if (flags.includes('u') && flags.includes('v')) {
    return {
      ok: false,
      problem: { code: 'unicode-flags', detail: 'The u and v flags cannot be used together.' },
    };
  }
  try {
    return { ok: true, regex: new RegExp(source, flags) };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, problem: problemOf(message) };
  }
}

/** The flags with one more or one less, in their usual order; u and v replace each other. */
export function toggleFlag(flags: string, flag: RegexFlag): string {
  const set = new Set(flags);
  if (set.has(flag)) {
    set.delete(flag);
  } else {
    set.add(flag);
    if (flag === 'u') set.delete('v');
    if (flag === 'v') set.delete('u');
  }
  return REGEX_FLAGS.filter((each) => set.has(each)).join('');
}
