/** Plain identifier of most languages: letters, digits, `_` and `$`, not starting with a digit. */
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

export function isIdentifier(name: string): boolean {
  return IDENTIFIER.test(name);
}

/**
 * A type name from any key: `first-name` → `FirstName`, `données` → `Donnees`,
 * `1st` → `_1st`; an empty result falls back to `fallback`.
 */
export function pascalCase(key: string, fallback = 'Item'): string {
  const words = key
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word !== '');
  const name = words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join('');
  if (name === '') {
    return fallback;
  }
  return /^\d/.test(name) ? `_${name}` : name;
}

/**
 * The English singular of a plural name, by simple rules (`Categories` → `Category`,
 * `Boxes` → `Box`, `Tools` → `Tool`); `undefined` when the name does not look plural.
 */
export function singular(name: string): string | undefined {
  if (/[^aeiou]ies$/i.test(name)) {
    return `${name.slice(0, -3)}y`;
  }
  if (/(?:ss|x|z|ch|sh)es$/i.test(name)) {
    return name.slice(0, -2);
  }
  if (/[^su]s$/i.test(name) && name.length > 1) {
    return name.slice(0, -1);
  }
  return undefined;
}

/** The name of the items of an array found under `key`: singular, or `…Item`. */
export function itemName(key: string): string {
  const base = pascalCase(key);
  return singular(base) ?? `${base}Item`;
}

/** The languages whose reserved names are known. */
export type NamingLanguage = 'typescript' | 'java';

const TYPESCRIPT_RESERVED = [
  // Global types a generated interface would shadow.
  'Error Date Response Request Event Node Element Document Window String Number Boolean ' +
    'Object Array Map Set WeakMap WeakSet Promise Record Partial Required Readonly Pick ' +
    'Omit Function Symbol BigInt RegExp JSON Math Intl Proxy Reflect',
  // Keywords and reserved words.
  'any as boolean break case catch class const continue debugger declare default delete ' +
    'do else enum export extends false finally for function if implements import in ' +
    'instanceof interface let never new null number object package private protected public ' +
    'return static string super switch symbol this throw true try type typeof undefined ' +
    'unknown var void while with yield',
]
  .join(' ')
  .split(' ');

const JAVA_RESERVED = [
  // Types of java.lang and of the usual imports.
  'Object String Integer Long Double Float Short Byte Character Boolean Number Math ' +
    'System Class Enum Record Override Exception Error Thread Void List Map Set Optional ' +
    'BigDecimal BigInteger LocalDate LocalDateTime OffsetDateTime Instant UUID URI',
  // Keywords and literals.
  'abstract assert boolean break byte case catch char class const continue default do ' +
    'double else enum extends final finally float for goto if implements import instanceof ' +
    'int interface long native new package private protected public return short static ' +
    'strictfp super switch synchronized this throw throws transient try void volatile while ' +
    'var record yield true false null',
]
  .join(' ')
  .split(' ');

/** Names a generated type must not take, per language (written as the language spells them). */
export const RESERVED_NAMES: Readonly<Record<NamingLanguage, ReadonlySet<string>>> = {
  typescript: new Set(TYPESCRIPT_RESERVED),
  java: new Set(JAVA_RESERVED),
};

/**
 * The type names given so far. Reserved names are compared as written; names already given
 * are compared without regard to case, since `Data` and `DATA` would share one file on
 * Windows or macOS (Java, C#: one file per class).
 */
export class NameRegistry {
  private readonly given = new Set<string>();

  constructor(private readonly reserved: ReadonlySet<string>) {}

  isFree(name: string): boolean {
    return !this.reserved.has(name) && !this.given.has(name.toLowerCase());
  }

  take(name: string): void {
    this.given.add(name.toLowerCase());
  }
}
