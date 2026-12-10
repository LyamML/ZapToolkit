/** What a quick pass over a TOML text finds before it is parsed. */
export interface TomlScan {
  /** Comments (`#` outside strings). */
  readonly comments: number;
  /** How deep `[` and `{` nest outside strings (a table header counts 1 or 2). */
  readonly depth: number;
}

/**
 * One linear pass over a TOML text, strings skipped (`"…"` with escapes, `'…'`, and their
 * triple-quoted forms): counts the comments and measures how deep arrays and inline tables
 * nest, so a crafted text is refused before the parser runs (spec § 5).
 */
export function scanToml(text: string): TomlScan {
  let comments = 0;
  let depth = 0;
  let deepest = 0;
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char === '#') {
      comments += 1;
      const end = text.indexOf('\n', index);
      index = end === -1 ? text.length : end;
    } else if (char === '"' || char === "'") {
      index = skipString(text, index, char);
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
  return { comments, depth: deepest };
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
