/** A start character of an XML name (the colon left out: it would make a prefix). */
const NAME_START = /[\p{L}_]/u;
/** Any other character of an XML name. */
const NAME_CHAR = /[\p{L}\p{M}\p{N}_.\-:\u{b7}]/u;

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
  const chars = Array.from(name, (char) => (NAME_CHAR.test(char) ? char : '_'));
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
