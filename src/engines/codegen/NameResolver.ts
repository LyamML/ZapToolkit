/** Plain identifier of most languages: letters, digits, `_` and `$`, not starting with a digit. */
const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** Combining accents left apart by `normalize('NFD')`: `é` becomes `e` once they are gone. */
const ACCENTS = /[\u0300-\u036f]/g;

/**
 * The longest name written for a key: a key of 10,000 characters must not become a field
 * of 10,000 characters (spec § 4). A suffix that keeps two names apart may come after it.
 */
export const MAX_IDENTIFIER = 64;

/** A name cut at {@link MAX_IDENTIFIER} characters. */
export function clipped(name: string): string {
  return name.slice(0, MAX_IDENTIFIER);
}

export function isIdentifier(name: string): boolean {
  return IDENTIFIER.test(name);
}

/**
 * A type name from any key: `first-name` → `FirstName`, `données` → `Donnees`,
 * `1st` → `_1st`; an empty result falls back to `fallback`.
 */
export function pascalCase(key: string, fallback = 'Item'): string {
  const parts = key
    .normalize('NFD')
    .replace(ACCENTS, '')
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word !== '');
  const name = parts.map(capitalized).join('');
  if (name === '') {
    return fallback;
  }
  return clipped(/^\d/.test(name) ? `_${name}` : name);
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
  return clipped(singular(base) ?? `${base}Item`);
}

/** The languages whose reserved names are known. */
export type NamingLanguage = 'typescript' | 'java' | 'kotlin' | 'csharp' | 'python' | 'go';

function wordSet(...groups: readonly string[]): ReadonlySet<string> {
  return new Set(groups.join(' ').split(' '));
}

const TYPESCRIPT_KEYWORDS =
  'any as boolean break case catch class const continue debugger declare default delete ' +
  'do else enum export extends false finally for function if implements import in ' +
  'instanceof interface let never new null number object package private protected public ' +
  'return static string super switch symbol this throw true try type typeof undefined ' +
  'unknown var void while with yield';

const JAVA_KEYWORDS =
  'abstract assert boolean break byte case catch char class const continue default do ' +
  'double else enum extends final finally float for goto if implements import instanceof ' +
  'int interface long native new package private protected public return short static ' +
  'strictfp super switch synchronized this throw throws transient try void volatile while ' +
  'var record yield true false null';

const KOTLIN_KEYWORDS =
  'as break class continue do else false for fun if in interface is null object package ' +
  'return super this throw true try typealias typeof val var when while';

const CSHARP_KEYWORDS =
  'abstract as base bool break byte case catch char checked class const continue decimal ' +
  'default delegate do double else enum event explicit extern false finally fixed float for ' +
  'foreach goto if implicit in int interface internal is lock long namespace new null object ' +
  'operator out override params private protected public readonly ref return sbyte sealed ' +
  'short sizeof stackalloc static string struct switch this throw true try typeof uint ulong ' +
  'unchecked unsafe ushort using virtual void volatile while';

const PYTHON_KEYWORDS =
  'False None True and as assert async await break class continue def del elif else except ' +
  'finally for from global if import in is lambda nonlocal not or pass raise return try ' +
  'while with yield';

const GO_KEYWORDS =
  'break case chan const continue default defer else fallthrough for func go goto if import ' +
  'interface map package range return select struct switch type var';

/** Names a generated type must not take, per language (written as the language spells them). */
export const RESERVED_NAMES: Readonly<Record<NamingLanguage, ReadonlySet<string>>> = {
  typescript: wordSet(
    // Global types a generated interface would shadow.
    'Error Date Response Request Event Node Element Document Window String Number Boolean ' +
      'Object Array Map Set WeakMap WeakSet Promise Record Partial Required Readonly Pick ' +
      'Omit Function Symbol BigInt RegExp JSON Math Intl Proxy Reflect',
    TYPESCRIPT_KEYWORDS,
  ),
  java: wordSet(
    // Types of java.lang and of the usual imports.
    'Object String Integer Long Double Float Short Byte Character Boolean Number Math ' +
      'System Class Enum Record Override Exception Error Thread Void List Map Set Optional ' +
      'BigDecimal BigInteger LocalDate LocalDateTime OffsetDateTime Instant UUID URI ' +
      'JsonProperty JsonInclude SerializedName Objects',
    JAVA_KEYWORDS,
  ),
  kotlin: wordSet(
    'Any Unit Nothing String Int Long Double Float Short Byte Char Boolean Number List Map ' +
      'Set Array Pair Triple Serializable SerialName BigInteger BigDecimal LocalDate ' +
      'OffsetDateTime JsonProperty SerializedName Json JsonClass',
    KOTLIN_KEYWORDS,
  ),
  csharp: wordSet(
    'Object String Int32 Int64 Double Decimal Boolean DateTime DateTimeOffset DateOnly Guid ' +
      'Uri List Dictionary BigInteger System Math Exception Attribute Type JsonPropertyName ' +
      'JsonProperty',
    CSHARP_KEYWORDS,
  ),
  python: wordSet(
    'BaseModel Field Optional List Dict Any Union TypedDict NotRequired UUID Enum',
    // Built-in types and functions a class of that name would hide.
    'str int float bool list dict set frozenset tuple bytes bytearray object type complex ' +
      'range len print id date datetime Decimal field dataclass',
    PYTHON_KEYWORDS,
  ),
  go: wordSet(
    // Predeclared types and identifiers of the universe block.
    'string int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 uintptr float32 ' +
      'float64 complex64 complex128 bool byte rune error any comparable true false nil iota',
    GO_KEYWORDS,
  ),
};

/**
 * Names a generated field must not take, per language: keywords, and the names the
 * generated code itself uses inside the class (types of the annotations, base methods).
 */
export const RESERVED_MEMBERS: Readonly<Record<NamingLanguage, ReadonlySet<string>>> = {
  typescript: new Set(),
  // Records may not have these components (JLS 8.10.1); classes keep them free too.
  java: wordSet(JAVA_KEYWORDS, '_ hashCode toString getClass wait notify notifyAll clone finalize'),
  kotlin: wordSet(KOTLIN_KEYWORDS),
  csharp: wordSet(
    CSHARP_KEYWORDS,
    'Equals GetHashCode ToString GetType MemberwiseClone Finalize EqualityContract ' +
      'Deconstruct PrintMembers',
  ),
  python: wordSet(
    PYTHON_KEYWORDS,
    // Written in annotations or defaults: a field of that name would hide them.
    'str int float bool list dict date datetime field model_config model_fields',
  ),
  go: wordSet(GO_KEYWORDS),
};

/**
 * Device names Windows refuses as file names, whatever their case and extension:
 * `Con.java` cannot be written (spec § 5, ZIP).
 */
export const WINDOWS_DEVICE_NAMES: ReadonlySet<string> = wordSet(
  'con prn aux nul com1 com2 com3 com4 com5 com6 com7 com8 com9 ' +
    'lpt1 lpt2 lpt3 lpt4 lpt5 lpt6 lpt7 lpt8 lpt9',
);

/** How a language writes the names of fields. */
export type CaseStyle = 'camel' | 'snake' | 'pascal';

/**
 * The words of a key, in ASCII: accents dropped (`é` → `e`), anything else that is not a
 * letter or a digit cuts words, and so does a change of case (`releasedOn`, `HTTPServer`).
 */
export function words(key: string): string[] {
  return key
    .normalize('NFD')
    .replace(ACCENTS, '')
    .split(/[^A-Za-z0-9]+/)
    .flatMap((part) => part.split(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/))
    .filter((word) => word !== '');
}

function capitalized(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

const CASE_JOINERS: Readonly<Record<CaseStyle, (parts: readonly string[]) => string>> = {
  camel: (parts) =>
    parts.map((word, index) => (index === 0 ? word.toLowerCase() : capitalized(word))).join(''),
  pascal: (parts) => parts.map(capitalized).join(''),
  snake: (parts) => parts.map((word) => word.toLowerCase()).join('_'),
};

/** Put before a name that would start with a digit; alone, the name of a key with no word. */
const PREFIX: Readonly<Record<CaseStyle, string>> = {
  camel: 'field',
  pascal: 'Field',
  snake: 'field_',
};

/**
 * A field name from any key, in the case of the language: only ASCII letters, digits and
 * `_`, never starting with a digit (`1st` → `field1st`), `field` when nothing is left.
 * Nothing of the key that is not a letter or a digit ever reaches the code (spec § 5).
 */
export function memberName(key: string, style: CaseStyle): string {
  const name = CASE_JOINERS[style](words(key));
  if (name === '') {
    return PREFIX[style].replace(/_$/, '');
  }
  return clipped(/^\d/.test(name) ? `${PREFIX[style]}${name}` : name);
}

/**
 * Gives the fields of one class their names: a reserved name gets a `_` suffix, a name
 * already given (compared without regard to case) a number, so two keys never share a field.
 */
export class MemberNamer {
  private readonly given = new Set<string>();

  /**
   * @param taken names the class already uses, such as its own name in C#.
   * @param adjust changes a name before it is checked, such as Pydantic's `model_` prefix.
   */
  constructor(
    private readonly style: CaseStyle,
    private readonly reserved: ReadonlySet<string>,
    taken: Iterable<string> = [],
    private readonly adjust: (name: string) => string = (name) => name,
  ) {
    for (const name of taken) this.given.add(name.toLowerCase());
  }

  name(key: string): string {
    let base = this.adjust(memberName(key, this.style));
    if (this.reserved.has(base)) base = `${base}_`;
    let name = base;
    for (let suffix = 2; this.given.has(name.toLowerCase()); suffix += 1) {
      name = `${base}${String(suffix)}`;
    }
    this.given.add(name.toLowerCase());
    return name;
  }
}

/**
 * The segments of a package or namespace typed by the user (`fr.lyamml.zap`), each one a
 * valid identifier: `..;/x` gives `x`, a keyword gets a `_` suffix. Never a path that climbs
 * out of the ZIP (spec § 5).
 */
export function packageSegments(name: string, reserved: ReadonlySet<string>): string[] {
  return name
    .split('.')
    .map((segment) =>
      segment
        .normalize('NFD')
        .replace(ACCENTS, '')
        .replace(/[^A-Za-z0-9_]/g, ''),
    )
    .filter((segment) => segment !== '')
    .map((segment) => (/^\d/.test(segment) ? `_${segment}` : segment))
    .map((segment) => (reserved.has(segment) ? `${segment}_` : segment));
}

/**
 * The type names given so far. Reserved names are compared as written; names already given
 * are compared without regard to case, since `Data` and `DATA` would share one file on
 * Windows or macOS (Java, C#: one file per class).
 */
export class NameRegistry {
  private readonly given = new Set<string>();

  /**
   * @param reserved names refused as written.
   * @param reservedAnyCase names refused whatever their case, written in lower case.
   */
  constructor(
    private readonly reserved: ReadonlySet<string>,
    private readonly reservedAnyCase: ReadonlySet<string> = new Set(),
  ) {}

  isFree(name: string): boolean {
    const lower = name.toLowerCase();
    return !this.reserved.has(name) && !this.reservedAnyCase.has(lower) && !this.given.has(lower);
  }

  take(name: string): void {
    this.given.add(name.toLowerCase());
  }
}
