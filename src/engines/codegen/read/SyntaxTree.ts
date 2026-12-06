import type { SyntaxNode } from '@lezer/common';

/** The children of a node of a Lezer tree, in order. */
export function* children(node: SyntaxNode): Generator<SyntaxNode> {
  for (let child = node.firstChild; child !== null; child = child.nextSibling) yield child;
}

/**
 * Where the first syntax error inside a node is, if any, without recursion (a deep tree
 * cannot overflow the stack). Nodes named in `ignored` are not looked into.
 */
export function firstError(
  node: SyntaxNode,
  ignored: ReadonlySet<string> = new Set(),
): number | undefined {
  const stack: SyntaxNode[] = [node];
  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    if (current.type.isError) return current.from;
    if (ignored.has(current.name)) continue;
    for (let child = current.lastChild; child !== null; child = child.prevSibling) {
      stack.push(child);
    }
  }
  return undefined;
}

const SIMPLE_ESCAPES: Readonly<Record<string, string>> = {
  n: '\n',
  t: '\t',
  r: '\r',
  b: '\b',
  f: '\f',
  v: '\v',
  s: ' ',
  '0': '\0',
};

/**
 * The text of a Java or TypeScript string literal: quotes taken off, escapes read
 * (`\n`, `A`, `\u{1F600}`, `\x41`, Java's octal `\101`). One pass, no backtracking.
 */
export function stringValue(literal: string): string {
  const body = literal.slice(1, -1);
  return body.replace(
    /\\(u\{[0-9a-fA-F]{1,6}\}|u+[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[0-7]{1,3}|[\s\S])/g,
    (_match, escape: string) => {
      if (escape.startsWith('u{')) {
        const code = parseInt(escape.slice(2, -1), 16);
        return code <= 0x10ffff ? String.fromCodePoint(code) : '';
      }
      if (escape.startsWith('u')) return String.fromCharCode(parseInt(escape.slice(-4), 16));
      if (escape.startsWith('x')) return String.fromCharCode(parseInt(escape.slice(1), 16));
      if (/^[0-7]{2,}|^[1-7]/.test(escape)) return String.fromCharCode(parseInt(escape, 8));
      if (escape === '\n' || escape === '\r') return '';
      return SIMPLE_ESCAPES[escape] ?? escape;
    },
  );
}

/**
 * The text without its line and block comments, to look for a keyword in the code only.
 * Linear: each comment is matched once, without backtracking into it.
 */
export function withoutComments(text: string): string {
  return text.replace(/\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$)/g, '');
}
