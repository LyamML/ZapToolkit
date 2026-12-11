import type { DataFormatId } from '../../engines/data/DataFormat';
import {
  highlightLines,
  type HighlightToken,
  type TokenKind,
} from '../../engines/json/JsonHighlighter';

type Highlighter = (text: string) => HighlightToken[][];

/** A longer line stays plain: its patterns could be slow on a text made to slow them down. */
const MAX_LINE_LENGTH = 1_000;

function plain(text: string): HighlightToken[] {
  return text === '' ? [] : [{ kind: 'plain', text }];
}

function token(kind: TokenKind, text: string): HighlightToken {
  return { kind, text };
}

/** A delimited text: the header row as keys, the delimiters as punctuation. */
function delimited(delimiter: string): Highlighter {
  return (text) =>
    text.split('\n').map((line, index) => {
      const tokens: HighlightToken[] = [];
      const cells = line.split(delimiter);
      cells.forEach((cell, position) => {
        if (position > 0) tokens.push(token('punct', delimiter));
        tokens.push(...(index === 0 && cell !== '' ? [token('key', cell)] : plain(cell)));
      });
      return tokens;
    });
}

/** A line of YAML or TOML: the key before `:` or `=`, a `[table]` header, a comment. */
const KEYED_LINE = /^(\s*(?:- )?)([^\s#:='"[\]{}][^:=#]*?|"[^"]*"|'[^']*')(\s*[:=])(.*)$/;
const TABLE_LINE = /^(\s*)(\[\[?[^[\]]*\]\]?)(.*)$/;

function keyed(withTables: boolean): Highlighter {
  return (text) =>
    text.split('\n').map((line) => {
      if (line.length > MAX_LINE_LENGTH) return plain(line);
      const table = withTables ? TABLE_LINE.exec(line) : null;
      if (table !== null) {
        return [...plain(table[1] ?? ''), token('key', table[2] ?? ''), ...plain(table[3] ?? '')];
      }
      const match = KEYED_LINE.exec(line);
      if (match === null || line.trimStart().startsWith('#')) return plain(line);
      return [
        ...plain(match[1] ?? ''),
        token('key', match[2] ?? ''),
        token('punct', (match[3] ?? '').trim()),
        ...plain(match[4] ?? ''),
      ];
    });
}

/** Tags as keys, brackets as punctuation, the rest as text. */
function xml(text: string): HighlightToken[][] {
  return text.split('\n').map((line) => {
    if (line.length > MAX_LINE_LENGTH) return plain(line);
    const tokens: HighlightToken[] = [];
    let last = 0;
    for (const match of line.matchAll(/<\/?[^<>\s/]+|\/?>|<[?!][^>]*>?/g)) {
      const index = match.index;
      tokens.push(...plain(line.slice(last, index)));
      const value = match[0];
      tokens.push(
        token(value.startsWith('<?') || value.startsWith('<!') ? 'literal' : 'punct', value),
      );
      last = index + value.length;
    }
    tokens.push(...plain(line.slice(last)));
    return tokens;
  });
}

/** The colours of a text in a data format: simple, line by line, never failing. */
export function highlighterOf(format: DataFormatId, delimiter?: string): Highlighter {
  switch (format) {
    case 'json':
    case 'jsonl':
      return highlightLines;
    case 'csv':
      return delimited(delimiter ?? ',');
    case 'tsv':
      return delimited(delimiter ?? '\t');
    case 'yaml':
      return keyed(false);
    case 'toml':
      return keyed(true);
    case 'xml':
      return xml;
  }
}
