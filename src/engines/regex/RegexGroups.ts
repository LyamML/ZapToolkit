/** A capturing group of a pattern: its number, and its name when it has one. */
export interface CaptureGroup {
  readonly number: number;
  readonly name: string | undefined;
}

/** `A` and `\u{41}` written in a group name, as the name the engine sees. */
function decodeName(raw: string): string {
  return raw.replace(/\\u\{([0-9a-fA-F]+)\}|\\u([0-9a-fA-F]{4})/g, (_all, long, short) =>
    String.fromCodePoint(Number.parseInt(String(long ?? short), 16)),
  );
}

/**
 * The capturing groups of a valid pattern, in the order of their opening parenthesis, which
 * is their number. Escaped parentheses, those of a character class, lookarounds and other
 * `(?…)` groups do not count. With v, a class can hold other classes.
 */
export function captureGroupsOf(source: string, flags: string): readonly CaptureGroup[] {
  const nested = flags.includes('v');
  const groups: CaptureGroup[] = [];
  let classDepth = 0;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (char === '\\') {
      i += 1;
    } else if (classDepth > 0) {
      if (char === ']') classDepth -= 1;
      else if (char === '[' && nested) classDepth += 1;
    } else if (char === '[') {
      classDepth = 1;
    } else if (char === '(') {
      if (source[i + 1] !== '?') {
        groups.push({ number: groups.length + 1, name: undefined });
      } else if (source[i + 2] === '<' && source[i + 3] !== '=' && source[i + 3] !== '!') {
        const close = source.indexOf('>', i + 3);
        groups.push({ number: groups.length + 1, name: decodeName(source.slice(i + 3, close)) });
      }
    }
  }
  return groups;
}
