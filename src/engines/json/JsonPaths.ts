/** A step from a value to one of its children: a key or an index. */
export type PathStep = string | number;

const SHORT_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** A key in a normalized path (RFC 9535 § 2.7): single quotes, escapes for the rest. */
function quoted(key: string): string {
  let out = "'";
  for (const char of key) {
    const code = char.codePointAt(0) ?? 0;
    if (char === "'" || char === '\\') {
      out += `\\${char}`;
    } else if (char === '\b') {
      out += '\\b';
    } else if (char === '\f') {
      out += '\\f';
    } else if (char === '\n') {
      out += '\\n';
    } else if (char === '\r') {
      out += '\\r';
    } else if (char === '\t') {
      out += '\\t';
    } else if (code < 0x20) {
      out += `\\u${code.toString(16).padStart(4, '0')}`;
    } else {
      out += char;
    }
  }
  return `${out}'`;
}

/** The normalized path of RFC 9535: `$['tools'][1]['name']`. */
export function normalizedPath(location: readonly PathStep[]): string {
  return `$${location.map((step) => `[${typeof step === 'number' ? String(step) : quoted(step)}]`).join('')}`;
}

/**
 * The same path in the short form people write: `$.tools[1].name`, brackets only for keys
 * that are not plain names (`$['first name']`). Still a valid RFC 9535 query.
 */
export function shortPath(location: readonly PathStep[]): string {
  return `$${location
    .map((step) => {
      if (typeof step === 'number') {
        return `[${String(step)}]`;
      }
      return SHORT_NAME.test(step) ? `.${step}` : `[${quoted(step)}]`;
    })
    .join('')}`;
}
