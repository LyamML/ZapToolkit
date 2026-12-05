import { parseTree, type Node, type ParseError } from 'jsonc-parser';

import { JsonError } from './JsonError';
import { JSON_LIMITS } from './JsonLimits';
import type { JsonMember, JsonNode } from './JsonNode';
import { LineIndex } from './LineIndex';

/**
 * The error codes of jsonc-parser. Its own `ParseErrorCode` is an ambient const
 * enum, which `verbatimModuleSyntax` cannot import, so the values are copied here.
 */
const ParseCode = {
  InvalidSymbol: 1,
  InvalidNumberFormat: 2,
  PropertyNameExpected: 3,
  ValueExpected: 4,
  ColonExpected: 5,
  CommaExpected: 6,
  CloseBraceExpected: 7,
  CloseBracketExpected: 8,
  EndOfFileExpected: 9,
  InvalidCommentToken: 10,
  UnexpectedEndOfComment: 11,
  UnexpectedEndOfString: 12,
  UnexpectedEndOfNumber: 13,
  InvalidUnicode: 14,
  InvalidEscapeCharacter: 15,
  InvalidCharacter: 16,
} as const;

/** A parse error, with the code read as a plain number. */
interface ParseFault {
  readonly error: number;
  readonly offset: number;
  readonly length: number;
}

/** The faults Zap names (spec § 2.6). The UI has one sentence for each. */
export type JsonIssueCode =
  | 'single-quotes'
  | 'smart-quotes'
  | 'trailing-comma'
  | 'missing-comma'
  | 'missing-colon'
  | 'unquoted-key'
  | 'comment'
  | 'unexpected-end'
  | 'unexpected'
  | 'trailing-text'
  | 'bad-number'
  | 'bad-literal'
  | 'control-character'
  | 'bad-escape';

/** The first fault of a text: where it is and what it is. */
export interface JsonIssue {
  readonly code: JsonIssueCode;
  readonly offset: number;
  readonly length: number;
  /** From 1. */
  readonly line: number;
  readonly column: number;
  /** The text in question: the unquoted key, the word, the number, the character. */
  readonly text?: string;
  /** What closes the value that ends too early, or the bracket after a trailing comma. */
  readonly expected?: '}' | ']' | '"';
}

/** A key written twice in one object: valid JSON, but the second value wins. */
export interface DuplicateKey {
  readonly key: string;
  /** Lines of the first and of the last occurrence, from 1. */
  readonly lines: readonly [number, number];
}

export type JsonAnalysis =
  | { readonly status: 'empty' }
  | {
      readonly status: 'valid';
      readonly root: JsonNode;
      readonly bytes: number;
      readonly duplicates: readonly DuplicateKey[];
    }
  | { readonly status: 'invalid'; readonly issue: JsonIssue; readonly bytes: number };

const PARSE_OPTIONS = {
  disallowComments: true,
  allowTrailingComma: false,
  allowEmptyContent: false,
};
const STRICT_NUMBER = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const LITERALS = new Set(['NaN', 'Infinity', 'undefined']);
const SMART_QUOTES = new Set(['“', '”', '‘', '’', '«', '»']);
const WORD = /^[A-Za-z_$][\w$]*$/;

/** Size of a text in UTF-8, without encoding it. */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4; // A surrogate pair: one character of 4 bytes.
      index += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

/**
 * How deep objects and arrays nest, in one pass over the characters (strings skipped),
 * before any tree is built.
 */
export function nestingDepth(text: string): number {
  let depth = 0;
  let deepest = 0;
  let inString = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (char === '\\') {
        index += 1;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
    } else if (char === '{' || char === '[') {
      depth += 1;
      deepest = Math.max(deepest, depth);
    } else if (char === '}' || char === ']') {
      depth = Math.max(0, depth - 1);
    }
  }
  return deepest;
}

/**
 * Checks a text against the size and depth limits, before anything heavy runs.
 * @throws JsonError `too-large` or `too-deep`.
 */
export function checkLimits(text: string): number {
  if (text.length > JSON_LIMITS.maxBytes) {
    throw new JsonError('too-large', 'The text is over the size limit', {
      bytes: utf8Length(text),
    });
  }
  const bytes = utf8Length(text);
  if (bytes > JSON_LIMITS.maxBytes) {
    throw new JsonError('too-large', 'The text is over the size limit', { bytes });
  }
  if (nestingDepth(text) > JSON_LIMITS.maxDepth) {
    throw new JsonError('too-deep', 'The text is nested too deep');
  }
  return bytes;
}

/**
 * Reads a JSON text strictly (RFC 8259): no comments, no trailing commas, strings and
 * numbers checked character by character. Gives Zap's own tree, or the first fault with
 * its line and column.
 * @throws JsonError `too-large` or `too-deep`, checked before parsing.
 */
export function analyzeJson(text: string): JsonAnalysis {
  if (text.trim() === '') {
    return { status: 'empty' };
  }
  const bytes = checkLimits(text);
  const errors: ParseError[] = [];
  const tree = parseTree(text, errors, PARSE_OPTIONS);
  const lines = new LineIndex(text);
  const first = errors[0];
  if (first !== undefined || tree === undefined) {
    const error: ParseFault = first ?? { error: ParseCode.ValueExpected, offset: 0, length: 0 };
    return { status: 'invalid', issue: classify(text, error, tree, lines), bytes };
  }
  const reader = new TreeReader(text, lines);
  try {
    const root = reader.read(tree);
    return { status: 'valid', root, bytes, duplicates: reader.duplicates };
  } catch (error) {
    if (error instanceof IssueFound) {
      return { status: 'invalid', issue: error.issue, bytes };
    }
    throw error;
  }
}

/** A fault found while building the tree (a string or a number the scanner let through). */
class IssueFound extends Error {
  constructor(readonly issue: JsonIssue) {
    super(issue.code);
  }
}

function issueAt(
  lines: LineIndex,
  code: JsonIssueCode,
  offset: number,
  length: number,
  extra: { text?: string; expected?: '}' | ']' | '"' } = {},
): JsonIssue {
  return { code, offset, length, ...lines.at(offset), ...extra };
}

/** Builds Zap's tree from the parser's, and notes the duplicate keys. */
class TreeReader {
  readonly duplicates: DuplicateKey[] = [];

  constructor(
    private readonly text: string,
    private readonly lines: LineIndex,
  ) {}

  read(node: Node): JsonNode {
    const { offset, length } = node;
    switch (node.type) {
      case 'object':
        return { kind: 'object', offset, length, entries: this.members(node.children ?? []) };
      case 'array':
        return {
          kind: 'array',
          offset,
          length,
          items: (node.children ?? []).map((child) => this.read(child)),
        };
      case 'string':
        return { kind: 'string', offset, length, ...this.string(node) };
      case 'number':
        return { kind: 'number', offset, length, raw: this.number(node) };
      case 'boolean':
        return { kind: 'boolean', offset, length, value: node.value === true };
      default:
        return { kind: 'null', offset, length };
    }
  }

  private members(properties: readonly Node[]): JsonMember[] {
    const seen = new Map<string, number>();
    const entries: JsonMember[] = [];
    for (const property of properties) {
      const [keyNode, valueNode] = property.children ?? [];
      if (keyNode === undefined || valueNode === undefined) {
        continue; // Cannot happen without a parse error.
      }
      const { value: key, raw: keyRaw } = this.string(keyNode);
      const firstOffset = seen.get(key);
      if (firstOffset === undefined) {
        seen.set(key, keyNode.offset);
      } else {
        this.duplicates.push({
          key,
          lines: [this.lines.at(firstOffset).line, this.lines.at(keyNode.offset).line],
        });
      }
      entries.push({ key, keyRaw, keyOffset: keyNode.offset, value: this.read(valueNode) });
    }
    return entries;
  }

  private string(node: Node): { value: string; raw: string } {
    const raw = this.text.slice(node.offset, node.offset + node.length);
    const fault = stringFault(raw);
    if (fault !== undefined) {
      const offset = node.offset + fault.index;
      throw new IssueFound(
        issueAt(this.lines, fault.code, offset, fault.length, {
          text: raw.slice(fault.index, fault.index + fault.length),
        }),
      );
    }
    return { value: typeof node.value === 'string' ? node.value : '', raw };
  }

  private number(node: Node): string {
    const raw = this.text.slice(node.offset, node.offset + node.length);
    if (!STRICT_NUMBER.test(raw)) {
      throw new IssueFound(
        issueAt(this.lines, 'bad-number', node.offset, node.length, { text: raw }),
      );
    }
    return raw;
  }
}

/** The first character of a string literal that strict JSON refuses. */
function stringFault(
  raw: string,
): { index: number; length: number; code: 'bad-escape' | 'control-character' } | undefined {
  for (let index = 1; index < raw.length - 1; index += 1) {
    const code = raw.charCodeAt(index);
    if (code < 0x20) {
      return { index, length: 1, code: 'control-character' };
    }
    if (raw[index] === '\\') {
      const next = raw[index + 1] ?? '';
      if (next === 'u') {
        if (!/^[0-9a-fA-F]{4}$/.test(raw.slice(index + 2, index + 6))) {
          return { index, length: 2, code: 'bad-escape' };
        }
        index += 5;
      } else if ('"\\/bfnrt'.includes(next) && next !== '') {
        index += 1;
      } else {
        return { index, length: 2, code: 'bad-escape' };
      }
    }
  }
  return undefined;
}

/** The next character that is not white space, from `offset` on, or the end. */
function nextSignificant(text: string, offset: number): { char: string; offset: number } {
  let index = offset;
  while (index < text.length && /\s/.test(text[index] ?? '')) {
    index += 1;
  }
  return { char: text[index] ?? '', offset: index };
}

function previousSignificant(text: string, offset: number): string {
  let index = offset - 1;
  while (index >= 0 && /\s/.test(text[index] ?? '')) {
    index -= 1;
  }
  return text[index] ?? '';
}

/** Turns the parser's first error into one of the faults of § 2.6. */
function classify(
  text: string,
  error: ParseFault,
  root: Node | undefined,
  lines: LineIndex,
): JsonIssue {
  const { offset, length } = error;
  const char = text[offset] ?? '';
  const token = text.slice(offset, offset + Math.max(length, 1));
  const atEnd = nextSignificant(text, offset).char === '';
  const at = (code: JsonIssueCode, extra: { text?: string; expected?: '}' | ']' | '"' } = {}) =>
    issueAt(lines, code, offset, length, extra);

  const code = error.error;
  switch (code) {
    case ParseCode.InvalidCommentToken:
    case ParseCode.UnexpectedEndOfComment:
      return at('comment');
    case ParseCode.CommaExpected:
      if (/\d/.test(char) && /\d/.test(text[offset - 1] ?? '')) {
        return numberStartingWithZero(text, offset, lines);
      }
      return char === '}' || char === ']' ? at('unexpected', { text: char }) : at('missing-comma');
    case ParseCode.ColonExpected:
      return at('missing-colon');
    case ParseCode.InvalidNumberFormat:
    case ParseCode.UnexpectedEndOfNumber:
      return at('bad-number', { text: token });
    case ParseCode.InvalidUnicode:
    case ParseCode.InvalidEscapeCharacter:
    case ParseCode.InvalidCharacter:
      return faultInString(text, offset, lines);
    case ParseCode.UnexpectedEndOfString:
      return unterminatedString(text, offset, lines);
    case ParseCode.EndOfFileExpected:
      return at('trailing-text');
    case ParseCode.CloseBraceExpected:
    case ParseCode.CloseBracketExpected: {
      const expected = code === ParseCode.CloseBraceExpected ? '}' : ']';
      return atEnd ? at('unexpected-end', { expected }) : at('unexpected', { text: char });
    }
    case ParseCode.PropertyNameExpected:
    case ParseCode.ValueExpected:
      if ((char === '}' || char === ']') && previousSignificant(text, offset) === ',') {
        return at('trailing-comma', { expected: char });
      }
      return atEnd ? at('unexpected-end') : at('unexpected', { text: char });
    default:
      return invalidSymbol(text, error, root, lines);
  }
}

/** A word, a quote or a character the scanner does not know. */
function invalidSymbol(
  text: string,
  error: ParseFault,
  root: Node | undefined,
  lines: LineIndex,
): JsonIssue {
  const { offset, length } = error;
  const char = text[offset] ?? '';
  const token = text.slice(offset, offset + length);
  const at = (code: JsonIssueCode, extra: { text?: string } = {}) =>
    issueAt(lines, code, offset, length, extra);

  if (root !== undefined && offset >= root.offset + root.length) {
    return at('trailing-text');
  }
  if (char === "'") {
    return at('single-quotes');
  }
  if (SMART_QUOTES.has(char)) {
    return at('smart-quotes');
  }
  if (char === '-' && text.startsWith('Infinity', offset + 1)) {
    return issueAt(lines, 'bad-literal', offset, 9, { text: '-Infinity' });
  }
  if (WORD.test(token)) {
    if (LITERALS.has(token)) {
      return at('bad-literal', { text: token });
    }
    if (nextSignificant(text, offset + length).char === ':') {
      return at('unquoted-key', { text: token });
    }
  }
  return at('unexpected', { text: token === '' ? char : token });
}

/** The scanner points at the string: Zap points at the character itself. */
function faultInString(text: string, offset: number, lines: LineIndex): JsonIssue {
  let end = offset + 1;
  while (end < text.length && text[end] !== '"') {
    end += text[end] === '\\' ? 2 : 1;
  }
  const raw = text.slice(offset, end + 1);
  const fault = stringFault(raw) ?? { index: 0, length: 1, code: 'control-character' };
  const at = offset + fault.index;
  return issueAt(lines, fault.code, at, fault.length, { text: text.slice(at, at + fault.length) });
}

/** `01`: the scanner reads two numbers; Zap names the number as written. */
function numberStartingWithZero(text: string, offset: number, lines: LineIndex): JsonIssue {
  let start = offset;
  while (start > 0 && /[\d.eE+-]/.test(text[start - 1] ?? '')) {
    start -= 1;
  }
  let end = offset;
  while (end < text.length && /[\d.eE+-]/.test(text[end] ?? '')) {
    end += 1;
  }
  return issueAt(lines, 'bad-number', start, end - start, { text: text.slice(start, end) });
}

/** A string cut by a line break, or by the end of the text. */
function unterminatedString(text: string, offset: number, lines: LineIndex): JsonIssue {
  const lineBreak = text.slice(offset).search(/[\r\n]/);
  if (lineBreak === -1) {
    return issueAt(lines, 'unexpected-end', offset, 0, { expected: '"' });
  }
  return issueAt(lines, 'control-character', offset + lineBreak, 1);
}
