/** The languages whose string literals the emitters write. */
export type LiteralLanguage = 'java' | 'kotlin' | 'csharp' | 'python' | 'go' | 'typescript';

const NAMED: Readonly<Record<string, string>> = { '\n': '\\n', '\r': '\\r', '\t': '\\t' };

/** Escaped with a backslash in every language; Kotlin adds `$` (string templates). */
const BACKSLASHED: Readonly<Record<LiteralLanguage, ReadonlySet<string>>> = {
  java: new Set(['"', '\\']),
  kotlin: new Set(['"', '\\', '$']),
  csharp: new Set(['"', '\\']),
  python: new Set(['"', '\\']),
  go: new Set(['"', '\\']),
  typescript: new Set(['"', '\\']),
};

/** Languages that write a character beyond U+FFFF as `\UXXXXXXXX`, not as two halves. */
const WIDE_ESCAPES: ReadonlySet<LiteralLanguage> = new Set(['python', 'go']);

const REPLACEMENT = 0xfffd;

/**
 * Characters that never reach generated code as they are: controls, format characters
 * (bidi marks, zero-width ones), line and paragraph separators, spaces other than the
 * plain one, half surrogates, private or unassigned code points, and the letters and
 * selectors that draw nothing (Hangul fillers, variation selectors). Seen or not, they
 * could hide code ("Trojan Source"); accents and other visible letters stay readable.
 */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}\p{Zs}]/u;

/** Letters and marks that draw nothing, as code point ranges (combining ones among them). */
const BLANK_RANGES: readonly (readonly [number, number])[] = [
  [0x034f, 0x034f],
  [0x115f, 0x1160],
  [0x17b4, 0x17b5],
  [0x180b, 0x180f],
  [0x3164, 0x3164],
  [0xfe00, 0xfe0f],
  [0xffa0, 0xffa0],
  [0xe0100, 0xe01ef],
];

/**
 * Whether one character (a code point) is hidden: everything but the hidden characters stays
 * as it is, the plain space included. Shared with the data formats writers.
 */
export function isHidden(char: string): boolean {
  if (char === ' ') return false;
  const code = char.codePointAt(0) ?? 0;
  return HIDDEN.test(char) || BLANK_RANGES.some(([start, end]) => code >= start && code <= end);
}

function hex(code: number, digits: number): string {
  return code.toString(16).padStart(digits, '0');
}

function isLoneSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdfff;
}

/** `\uXXXX` for each UTF-16 half of a character. */
function utf16Escape(char: string): string {
  return char
    .split('')
    .map((half) => `\\u${hex(half.charCodeAt(0), 4)}`)
    .join('');
}

/**
 * The inside of a string literal, without its quotes: `"` and `\` (and `$` in Kotlin) get
 * a backslash, line breaks and tabs their usual escape, hidden characters a `\u` escape;
 * the rest, accents included, stays as it is. A key of the data can never close the
 * literal, start a new line or hide code (spec § 5, "Trojan Source").
 */
export function escapeLiteral(text: string, language: LiteralLanguage): string {
  const backslashed = BACKSLASHED[language];
  const wide = WIDE_ESCAPES.has(language);
  let out = '';
  for (const char of text) {
    const named = NAMED[char];
    const code = char.codePointAt(0) ?? REPLACEMENT;
    if (named !== undefined) {
      out += named;
    } else if (backslashed.has(char)) {
      out += `\\${char}`;
    } else if (!isHidden(char)) {
      out += char;
    } else if (code > 0xffff) {
      out += wide ? `\\U${hex(code, 8)}` : utf16Escape(char);
    } else {
      // Go has no escape for half a surrogate pair: it becomes the replacement character.
      const safe = language === 'go' && isLoneSurrogate(code) ? REPLACEMENT : code;
      out += `\\u${hex(safe, 4)}`;
    }
  }
  return out;
}

/** A double-quoted string literal of the language holding exactly `text`. */
export function quote(text: string, language: LiteralLanguage): string {
  return `"${escapeLiteral(text, language)}"`;
}

/** The marks `encoding/json` accepts in a tag name besides letters and digits (`isValidTag`). */
const GO_TAG_MARKS = '!#$%&()*+-./:;<=>?@[]^_{|}~ ';

/** `isValidTag` of Go's encoding/json, minus the letters that draw nothing. */
function isGoTagName(name: string): boolean {
  if (name === '') return false;
  for (const char of name) {
    if (GO_TAG_MARKS.includes(char)) continue;
    if (!/^[\p{L}\p{Nd}]$/u.test(char) || isHidden(char)) return false;
  }
  return true;
}

/**
 * A Go struct tag for a JSON name: `` `json:"name,omitempty"` ``. The name `-` is written
 * `-,`, since `json:"-"` would leave the field out. A name `encoding/json` cannot read from
 * a tag (empty, or with a comma, a quote, a backslash, a control or hidden character) gets
 * no tag: `undefined`, and the emitter says so in a comment.
 */
export function goJsonTag(name: string, omitEmpty: boolean): string | undefined {
  const flags = omitEmpty ? ',omitempty' : '';
  if (name === '-') return `\`json:"-,${flags.slice(1)}"\``;
  if (!isGoTagName(name)) return undefined;
  return `\`json:"${name}${flags}"\``;
}

/**
 * JSON text with its hidden characters escaped (`\uXXXX`); accents stay readable. In JSON
 * such characters only ever appear inside strings, where the escape means the same thing.
 */
export function safeJson(json: string): string {
  let out = '';
  for (const char of json) {
    out += char !== '\n' && isHidden(char) ? utf16Escape(char) : char;
  }
  return out;
}
