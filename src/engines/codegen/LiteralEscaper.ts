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

function hex(code: number, digits: number): string {
  return code.toString(16).padStart(digits, '0');
}

function isPrintableAscii(code: number): boolean {
  return code >= 0x20 && code <= 0x7e;
}

function isLoneSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdfff;
}

/**
 * The inside of a string literal, without its quotes: printable ASCII stays, `"` and `\`
 * (and `$` in Kotlin) get a backslash, line breaks and tabs their usual escape, and every
 * other character, controls, bidi marks, invisible ones and all non-ASCII letters, is
 * written as a `\u` escape. A key of the data can never close the literal, start a new
 * line or hide code (spec § 5, "Trojan Source").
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
    } else if (isPrintableAscii(code)) {
      out += char;
    } else if (code > 0xffff) {
      out += wide
        ? `\\U${hex(code, 8)}`
        : char
            .split('')
            .map((half) => `\\u${hex(half.charCodeAt(0), 4)}`)
            .join('');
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

/**
 * A Go struct tag for a JSON name: `` `json:"name,omitempty"` ``. The tag is a raw string,
 * so a backquote of the name is written as the escape \u0060, which the tag's own unquoting reads back.
 */
export function goJsonTag(name: string, omitEmpty: boolean): string {
  const inner = escapeLiteral(name, 'go').replaceAll('`', '\\u0060');
  return `\`json:"${inner}${omitEmpty ? ',omitempty' : ''}"\``;
}

/**
 * JSON text with every character outside printable ASCII escaped. In JSON such characters
 * only ever appear inside strings, where `\uXXXX` means the same thing.
 */
export function asciiJson(json: string): string {
  return json.replace(/[^\n\x20-\x7e]/g, (char) => `\\u${hex(char.charCodeAt(0), 4)}`);
}
