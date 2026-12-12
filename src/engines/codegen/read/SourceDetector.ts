/** Languages Zap recognises but does not read yet (spec 2.5, point 4). */
export type UnsupportedLanguage = 'python' | 'kotlin' | 'go' | 'csharp' | 'sql';

/** Languages Zap reads. */
export type SourceLanguage = 'json' | 'java' | 'typescript' | 'json-schema';

export type DetectedSource =
  | { readonly kind: 'empty' }
  | { readonly kind: 'source'; readonly language: SourceLanguage }
  | { readonly kind: 'unsupported'; readonly language: UnsupportedLanguage }
  | { readonly kind: 'unknown' };

/** Only the start of the text is looked at (spec 2.5). */
export const DETECTION_BYTES = 64 * 1024;

/** A line is looked at up to this length: every expression below runs in bounded time. */
const LINE_LENGTH = 300;

type Scored = 'java' | 'typescript' | UnsupportedLanguage;

/**
 * Words a declaration may start with, taken off before the tests (`public static final`).
 * Each is a fixed word followed by spaces, at most six of them: no backtracking to speak of.
 */
const MODIFIERS =
  /^(?:(?:public|private|protected|internal|static|final|abstract|sealed|export|declare|default|readonly|const|open)\s+){0,6}/;

/**
 * Marks of each language, tested on a trimmed line without its modifiers (`raw` for the
 * line as written). Anchored at the start, quantifiers bounded: linear on any input (§ 5).
 */
const MARKS: readonly {
  readonly language: Scored;
  readonly test: RegExp;
  readonly raw?: true;
  /** A mark no other language has counts for several lines. */
  readonly strong?: true;
}[] = [
  // Java
  { language: 'java', test: /^(?:package|import)\s+(?:static\s+)?[\w.]{1,200}(?:\.\*)?\s*;$/ },
  { language: 'java', test: /^record\s+\w{1,100}\s*[(<]/ },
  { language: 'java', test: /^@[A-Z]\w{0,60}(?:\(|$|\s)/ },
  {
    language: 'java',
    test: /^(?!(?:type|let|var|const)\s)[A-Za-z_][\w.]{0,100}(?:<[^;=(){}:]{0,200}>)?(?:\[\]){0,3}\s+[A-Za-z_$][\w$]{0,100}\s*(?:;|=[^=>])/,
  },
  // Both: a tie is settled for Java, as the spec reads `class X`.
  { language: 'java', test: /^(?:class|enum)\s+[\w$]{1,100}\s*(?:[{<]|extends|implements|$)/ },
  {
    language: 'typescript',
    test: /^(?:class|enum)\s+[\w$]{1,100}\s*(?:[{<]|extends|implements|$)/,
  },
  // TypeScript
  { language: 'typescript', test: /^export\s/, raw: true },
  // An enum member given a string: `New = "new"`, alone or on the line of its enum.
  { language: 'typescript', test: /^enum\s+[\w$]{1,100}\s*\{[^}]{0,200}=\s*["']/ },
  { language: 'typescript', test: /^[A-Za-z_$][\w$]{0,100}\s*=\s*["'][^"';]{0,200}["'],?$/ },
  { language: 'typescript', test: /^import\s[^;]{0,250}\sfrom\s+["']/ },
  { language: 'typescript', test: /^type\s+[\w$]{1,100}(?:<[^=]{0,200}>)?\s*=/ },
  {
    language: 'typescript',
    test: /^interface\s+[\w$]{1,100}(?:<[^{]{0,200}>)?\s*(?:extends\s|\{)/,
  },
  {
    language: 'typescript',
    test: /^(?:["'][^"']{0,100}["']|[A-Za-z_$][\w$]{0,100})\??\s*:\s*[\w"'{[(]/,
  },
  // Kotlin
  { language: 'kotlin', test: /^data\s+class\s/, strong: true },
  { language: 'kotlin', test: /^(?:val|var)\s+\w{1,100}\s*:/ },
  { language: 'kotlin', test: /^fun\s+[\w<]/ },
  // Go
  { language: 'go', test: /^type\s+\w{1,100}\s+struct\b/, strong: true },
  { language: 'go', test: /^func\s/ },
  // C#
  { language: 'csharp', test: /\{\s{0,20}get;/, strong: true },
  { language: 'csharp', test: /^using\s+[\w.]{1,200};$/ },
  { language: 'csharp', test: /^namespace\s+[\w.]{1,200}/ },
  // Python
  { language: 'python', test: /^@dataclass\b/, strong: true },
  { language: 'python', test: /^class\s+\w{1,100}\s*\(\s*(?:BaseModel|TypedDict)\b/, strong: true },
  { language: 'python', test: /^def\s+\w{1,100}\s*\(/ },
  { language: 'python', test: /^from\s+[\w.]{1,200}\s+import\s/ },
  {
    language: 'python',
    test: /^\w{1,100}\s*:\s*(?:str|int|float|bool|list|dict|Optional|List|Dict|datetime|Decimal)(?![\w;])/,
  },
  // SQL
  { language: 'sql', test: /^create\s+(?:temporary\s+)?table\b/i, strong: true },
];

/** The order a tie is settled in: the languages Zap reads first. */
const ORDER: readonly Scored[] = ['java', 'typescript', 'kotlin', 'csharp', 'go', 'python', 'sql'];

const COMMENT = /^(?:\/\/|\/\*|\*|#)/;

/**
 * Tells the language of a pasted source from its first 64 KB: JSON when it starts with `{`
 * or `[`, otherwise the language whose marks most lines have. A guess, never a reading:
 * the reader of the language says whether the text is valid.
 */
export function detectSource(text: string): DetectedSource {
  const lines = text.slice(0, DETECTION_BYTES).split('\n');
  const scores = new Map<Scored, number>();
  let first: string | undefined;
  for (const line of lines) {
    const trimmed = line.trim().slice(0, LINE_LENGTH);
    if (trimmed === '') continue;
    if (first === undefined && !COMMENT.test(trimmed)) first = trimmed;
    if (first === undefined) continue;
    if (first.startsWith('{') || first.startsWith('[')) {
      return { kind: 'source', language: looksLikeSchema(text) ? 'json-schema' : 'json' };
    }
    const bare = trimmed.replace(MODIFIERS, '');
    for (const mark of MARKS) {
      if (mark.test.test(mark.raw === true ? trimmed : bare)) {
        scores.set(
          mark.language,
          (scores.get(mark.language) ?? 0) + (mark.strong === true ? 3 : 1),
        );
      }
    }
  }
  if (first === undefined) return { kind: 'empty' };
  let best: Scored | undefined;
  for (const language of ORDER) {
    if ((scores.get(language) ?? 0) > (best === undefined ? 0 : (scores.get(best) ?? 0))) {
      best = language;
    }
  }
  if (best === undefined) return { kind: 'unknown' };
  return best === 'java' || best === 'typescript'
    ? { kind: 'source', language: best }
    : { kind: 'unsupported', language: best };
}

/** Keys of a root object that make it a schema, with `"type": "object"` (spec 2.5). */
const SCHEMA_KEYS = new Set(['properties', '$defs', 'definitions']);

/**
 * A JSON Schema, by the keys of its root object (spec 2.5): `$schema`, or `properties`,
 * `$defs` or `definitions` with `"type": "object"`. Read token by token over the first
 * 64 KB, without parsing: a schema being typed, a brace missing, is told all the same.
 */
export function looksLikeSchema(text: string): boolean {
  const keys = rootKeys(text.slice(0, DETECTION_BYTES));
  if (keys.has('$schema')) return true;
  return keys.get('type') === 'object' && [...SCHEMA_KEYS].some((key) => keys.has(key));
}

/**
 * The keys of the root object, each with its value when that value is a string. One pass
 * over the characters, strings skipped as a whole: linear on any input.
 */
function rootKeys(text: string): Map<string, string | undefined> {
  const keys = new Map<string, string | undefined>();
  const start = text.search(/\S/);
  if (start < 0 || text[start] !== '{') return keys;
  let depth = 0;
  /** The last string read at depth 1, and whether it was a key. */
  let key: string | undefined;
  let afterColon = false;
  for (let index = start; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      const end = stringEnd(text, index);
      if (depth === 1) {
        const value = unquoted(text.slice(index + 1, end));
        if (afterColon && key !== undefined) {
          keys.set(key, value);
          key = undefined;
          afterColon = false;
        } else {
          key = value;
        }
      }
      index = end;
    } else if (char === '{' || char === '[') {
      depth += 1;
      if (depth === 2) afterColon = false;
    } else if (char === '}' || char === ']') {
      depth -= 1;
      if (depth <= 0) break;
    } else if (char === ':' && depth === 1 && key !== undefined) {
      keys.set(key, undefined);
      afterColon = true;
    } else if (char === ',' && depth === 1) {
      key = undefined;
      afterColon = false;
    }
  }
  return keys;
}

/** Where the string that starts at `start` ends, its closing quote, or the text's end. */
function stringEnd(text: string, start: number): number {
  for (let index = start + 1; index < text.length; index += 1) {
    if (text[index] === '\\') index += 1;
    else if (text[index] === '"') return index;
  }
  return text.length;
}

/** A key as written, its common escapes undone; enough to compare it with a keyword. */
function unquoted(raw: string): string {
  return raw.includes('\\') ? raw.replace(/\\(.)/g, '$1') : raw;
}
