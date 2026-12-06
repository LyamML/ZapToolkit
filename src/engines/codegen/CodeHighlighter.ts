import type { HighlightToken, TokenKind } from '../json/JsonHighlighter';

/** The languages the highlighter knows; JSON Schema goes through the JSON highlighter. */
export type HighlightLanguage = 'typescript' | 'java' | 'kotlin' | 'csharp' | 'python' | 'go';

function words(text: string): ReadonlySet<string> {
  return new Set(text.split(' '));
}

/** Keywords and built-in types, drawn like the literals of JSON (mockup). */
const KEYWORDS: Readonly<Record<HighlightLanguage, ReadonlySet<string>>> = {
  typescript: words(
    'export import from interface type readonly const string number boolean null unknown ' +
      'true false',
  ),
  java: words(
    'package import public private protected static final class record return void this ' +
      'new int long double boolean if instanceof true false null',
  ),
  kotlin: words('package import data class val var typealias null true false'),
  csharp: words(
    'using namespace public class record required get set init string int long double bool ' +
      'object null true false',
  ),
  python: words('from import class pass None True False str int float bool list dict'),
  go: words('package import type struct string int int64 float64 bool any map'),
};

const PUNCT = new Set(['{', '}', '(', ')', '[', ']', ';', ':', ',', '=', '<', '>', '?']);

/**
 * Cuts generated code into coloured pieces, line by line, as the JSON highlighter does for
 * JSON: strings, numbers, keywords, punctuation; comments stay plain. The pieces are text
 * only; the page draws them as text nodes, never as HTML.
 */
export function highlightCode(text: string, language: HighlightLanguage): HighlightToken[][] {
  const keywords = KEYWORDS[language];
  const comment = language === 'python' ? '#' : '//';
  return text.split('\n').map((line) => highlightLine(line, keywords, comment));
}

function highlightLine(
  line: string,
  keywords: ReadonlySet<string>,
  comment: string,
): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  let plain = '';
  const push = (kind: TokenKind, value: string): void => {
    if (plain !== '') {
      tokens.push({ kind: 'plain', text: plain });
      plain = '';
    }
    tokens.push({ kind, text: value });
  };
  let index = 0;
  while (index < line.length) {
    const rest = line.slice(index);
    const char = line[index] ?? '';
    if (rest.startsWith(comment)) {
      plain += rest;
      break;
    }
    if (char === '"' || char === '`') {
      const end = stringEnd(line, index, char);
      push('string', line.slice(index, end));
      index = end;
      continue;
    }
    if (PUNCT.has(char)) {
      push('punct', char);
      index += 1;
      continue;
    }
    const word = /^[A-Za-z_$][\w$]*/.exec(rest)?.[0];
    if (word !== undefined && !/[\w$@.]/.test(line[index - 1] ?? '')) {
      if (keywords.has(word)) push('literal', word);
      else plain += word;
      index += word.length;
      continue;
    }
    const number = /^\d[\d.]*/.exec(rest)?.[0];
    if (number !== undefined && !/[\w$]/.test(line[index - 1] ?? '')) {
      push('number', number);
      index += number.length;
      continue;
    }
    plain += word ?? char;
    index += word?.length ?? 1;
  }
  if (plain !== '') tokens.push({ kind: 'plain', text: plain });
  return tokens;
}

/** Where a string that starts at `start` ends: after its closing quote, or at the line end. */
function stringEnd(line: string, start: number, quote: string): number {
  let index = start + 1;
  while (index < line.length) {
    const char = line[index];
    if (char === '\\' && quote === '"') {
      index += 2;
    } else if (char === quote) {
      return index + 1;
    } else {
      index += 1;
    }
  }
  return line.length;
}
