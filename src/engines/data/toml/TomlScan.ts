/** What a quick pass over a TOML text finds before it is parsed. */
export interface TomlScan {
  /** Comments (`#` outside strings). */
  readonly comments: number;
  /** How deep `[` and `{` nest outside strings (a table header counts 1 or 2). */
  readonly depth: number;
  /** Dates and times as written, in the order of the text. */
  readonly dates: readonly string[];
  /** Floats as written (a point, an exponent, `inf` or `nan`), in the order of the text. */
  readonly floats: readonly string[];
}

const DATE =
  /\d{4}-\d{2}-\d{2}(?:[Tt ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:[Zz]|[+-]\d{2}:\d{2})?)?|\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?/y;
const NUMBER = /[+-]?(?:inf|nan)|[+-]?\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d[\d_]*)?/y;
/** What a literal cannot follow: it would be the end of a key or of another word. */
const WORD = /[A-Za-z0-9_.-]/;

/**
 * One linear pass over a TOML text, strings skipped (`"…"` with escapes, `'…'`, and their
 * triple-quoted forms): counts the comments and measures how deep arrays and inline tables
 * nest, so a crafted text is refused before the parser runs (spec § 5). It also notes the
 * dates and floats as written: the parser gives them as `Date` and `number`, which lose
 * digits.
 */
export function scanToml(text: string): TomlScan {
  let comments = 0;
  let depth = 0;
  let deepest = 0;
  let index = 0;
  const dates: string[] = [];
  const floats: string[] = [];
  while (index < text.length) {
    const char = text[index];
    if (char === '#') {
      comments += 1;
      const end = text.indexOf('\n', index);
      index = end === -1 ? text.length : end;
    } else if (char === '"' || char === "'") {
      index = skipString(text, index, char);
    } else if (/[\d+\-in]/.test(char ?? '') && !WORD.test(text[index - 1] ?? '')) {
      index = literal(text, index, dates, floats);
    } else {
      if (char === '[' || char === '{') {
        depth += 1;
        deepest = Math.max(deepest, depth);
      } else if (char === ']' || char === '}') {
        depth = Math.max(0, depth - 1);
      }
      index += 1;
    }
  }
  return { comments, depth: deepest, dates, floats };
}

/** Notes the date or float that starts at `start`; the index after the token. */
function literal(text: string, start: number, dates: string[], floats: string[]): number {
  DATE.lastIndex = start;
  const date = DATE.exec(text);
  if (date !== null) {
    dates.push(date[0].trimEnd());
    return start + date[0].length;
  }
  NUMBER.lastIndex = start;
  const number = NUMBER.exec(text);
  if (number === null) return start + 1;
  if (/[.eEin]/.test(number[0])) floats.push(number[0]);
  return start + number[0].length;
}

/** The index just after the string that starts at `start`. */
function skipString(text: string, start: number, quote: string): number {
  const triple = text.startsWith(quote.repeat(3), start);
  const closing = triple ? quote.repeat(3) : quote;
  let index = start + closing.length;
  while (index < text.length) {
    if (quote === '"' && text[index] === '\\') {
      index += 2;
      continue;
    }
    if (text.startsWith(closing, index)) {
      // `""""` closes with the last three quotes of a run.
      let end = index + closing.length;
      while (triple && text[end] === quote && end - index < 5) end += 1;
      return end;
    }
    if (!triple && text[index] === '\n') return index;
    index += 1;
  }
  return index;
}
