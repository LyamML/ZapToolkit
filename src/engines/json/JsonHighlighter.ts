/** What a piece of a JSON line is, for its colour. */
export type TokenKind = 'key' | 'string' | 'number' | 'literal' | 'punct' | 'plain';

export interface HighlightToken {
  readonly kind: TokenKind;
  readonly text: string;
}

const PUNCT = new Set(['{', '}', '[', ']', ':', ',']);

/**
 * Cuts a text into coloured pieces, line by line. It never fails: a broken text is still
 * coloured as far as it makes sense, and the rest is plain. The pieces are text only; the
 * page draws them as text nodes, never as HTML.
 */
export function highlightLines(text: string): HighlightToken[][] {
  return text.split('\n').map(highlightLine);
}

function highlightLine(line: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  let index = 0;
  let plain = '';
  const push = (kind: TokenKind, value: string): void => {
    if (plain !== '') {
      tokens.push({ kind: 'plain', text: plain });
      plain = '';
    }
    tokens.push({ kind, text: value });
  };
  while (index < line.length) {
    const char = line[index] ?? '';
    if (char === '"') {
      const end = stringEnd(line, index);
      const value = line.slice(index, end);
      push(/^\s*:/.test(line.slice(end)) ? 'key' : 'string', value);
      index = end;
    } else if (PUNCT.has(char)) {
      push('punct', char);
      index += 1;
    } else {
      const match = /^(?:-?\d[\d.eE+-]*|true|false|null)(?![\w$])/.exec(line.slice(index));
      if (match !== null && !/[\w$]/.test(line[index - 1] ?? '')) {
        push(/\d/.test(match[0]) ? 'number' : 'literal', match[0]);
        index += match[0].length;
      } else {
        plain += char;
        index += 1;
      }
    }
  }
  if (plain !== '') {
    tokens.push({ kind: 'plain', text: plain });
  }
  return tokens;
}

/** Where a string that starts at `start` ends: after its closing quote, or at the line end. */
function stringEnd(line: string, start: number): number {
  let index = start + 1;
  while (index < line.length) {
    const char = line[index];
    if (char === '\\') {
      index += 2;
    } else if (char === '"') {
      return index + 1;
    } else {
      index += 1;
    }
  }
  return line.length;
}
