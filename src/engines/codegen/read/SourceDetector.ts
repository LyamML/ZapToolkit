/** Languages Zap recognises but does not read yet (spec 2.5, point 4). */
export type UnsupportedLanguage = 'python' | 'kotlin' | 'go' | 'csharp' | 'sql';

/** Languages Zap reads. */
export type SourceLanguage = 'json' | 'java' | 'typescript';

export type DetectedSource =
  | { readonly kind: 'empty' }
  | { readonly kind: 'source'; readonly language: SourceLanguage }
  | { readonly kind: 'unsupported'; readonly language: UnsupportedLanguage }
  | { readonly kind: 'unknown' };

/** Only the start of the text is looked at (spec 2.5). */
export const DETECTION_BYTES = 64 * 1024;

/** A line is looked at up to this length: every expression below runs in bounded time. */
const LINE_LENGTH = 300;

type Scored = Exclude<SourceLanguage, 'json'> | UnsupportedLanguage;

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
      return { kind: 'source', language: 'json' };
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
