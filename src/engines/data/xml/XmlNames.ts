import { isHidden } from '../../codegen/LiteralEscaper';

/**
 * A start character of an XML name (XML 1.0, 5th edition, § 2.3), the colon left out (it
 * would make a prefix) and the joiners U+200C and U+200D too (invisible).
 */
const NAME_START =
  /[A-Z_a-z\u{c0}-\u{d6}\u{d8}-\u{f6}\u{f8}-\u{2ff}\u{370}-\u{37d}\u{37f}-\u{1fff}\u{2070}-\u{218f}\u{2c00}-\u{2fef}\u{3001}-\u{d7ff}\u{f900}-\u{fdcf}\u{fdf0}-\u{fffd}\u{10000}-\u{effff}]/u;
/** Any other character of an XML name (combining marks among them, tested one by one). */
// eslint-disable-next-line no-misleading-character-class -- XML ranges, one character at a time
const NAME_EXTRA = /[-.0-9:\u{b7}\u{300}-\u{36f}\u{203f}-\u{2040}]/u;

/** A character a name may hold; hidden ones (joiners, BOM) are left out all the same. */
function isNameChar(char: string): boolean {
  return (NAME_START.test(char) || NAME_EXTRA.test(char)) && !isHidden(char);
}

/** Whether a key can be an element or attribute name as it is. */
export function isXmlName(name: string): boolean {
  return xmlName(name) === name;
}

/**
 * A key made into a valid XML name (spec § 9): every character that a name cannot hold
 * becomes `_`, and a name that cannot start as it does gets `_` in front (`1a` → `_1a`,
 * `a b` → `a_b`, `` → `_`).
 */
export function xmlName(name: string): string {
  const chars = Array.from(name, (char) => (isNameChar(char) ? char : '_'));
  const first = chars[0];
  if (first === undefined) return '_';
  return NAME_START.test(first) ? chars.join('') : `_${chars.join('')}`;
}

/** Whether a character may appear in an XML 1.0 document at all. */
export function isXmlChar(code: number): boolean {
  return (
    code === 0x9 ||
    code === 0xa ||
    code === 0xd ||
    (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code <= 0xfffd) ||
    (code >= 0x10000 && code <= 0x10ffff)
  );
}
