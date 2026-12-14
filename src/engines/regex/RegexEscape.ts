/** Characters a pattern reads as syntax, and the slash that ends a `/…/` literal. */
const SYNTAX = /[\\^$.*+?()[\]{}|/]/g;

/**
 * A pattern that matches the text exactly, with or without the u and v flags: syntax
 * characters get a backslash, line breaks and tabs their escape. Unlike `RegExp.escape`,
 * letters, digits and spaces stay readable.
 */
export function escapeRegex(text: string): string {
  return text
    .replace(SYNTAX, '\\$&')
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll('\t', '\\t');
}
