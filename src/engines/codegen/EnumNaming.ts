import { clipped, words } from './NameResolver';

/** How a language spells the members of an enumeration. */
export type EnumCase = 'constant' | 'pascal';

function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

const JOINERS: Readonly<Record<EnumCase, (parts: readonly string[]) => string>> = {
  constant: (parts) => parts.map((word) => word.toUpperCase()).join('_'),
  pascal: (parts) => parts.map(capitalized).join(''),
};

/** Put before a member that would start with a digit; alone, a value with no word. */
const PREFIX: Readonly<Record<EnumCase, { readonly alone: string; readonly before: string }>> = {
  constant: { alone: 'VALUE', before: 'VALUE_' },
  pascal: { alone: 'Value', before: 'Value' },
};

/**
 * The member names of an enumeration from its JSON values: `in progress` → `IN_PROGRESS`
 * (Java, Kotlin, Python) or `InProgress` (C#, Go), only ASCII letters, digits and `_`,
 * never starting with a digit. A reserved name gets a `_` suffix and two values that would
 * share a name (compared without regard to case) a number: each value keeps its member.
 */
export function enumMembers(
  values: readonly string[],
  style: EnumCase,
  reserved: ReadonlySet<string> = new Set(),
): string[] {
  const given = new Set<string>();
  return values.map((value) => {
    const joined = JOINERS[style](words(value));
    let base = joined === '' ? PREFIX[style].alone : joined;
    if (/^\d/.test(base)) base = `${PREFIX[style].before}${base}`;
    base = clipped(base);
    if (reserved.has(base)) base = `${base}_`;
    let name = base;
    for (let suffix = 2; given.has(name.toLowerCase()); suffix += 1) {
      name = `${base}${String(suffix)}`;
    }
    given.add(name.toLowerCase());
    return name;
  });
}
