import { detectDelimiter } from './csv/DelimiterDetector';
import { DATA_LIMITS } from './DataLimits';
import { formatOfFileName, type DataFormatId } from './DataFormat';

/** What the detection found, and whether the extension of the file decided it. */
export interface Detection {
  readonly format: DataFormatId;
  readonly byExtension: boolean;
}

const XML_START = /^(?:<\?xml|<!--|<!DOCTYPE|<[\p{L}_])/u;
const TOML_HEADER = /^\[\[?[^[\]\n]+\]\]?[ \t]*(?:#.*)?$/;
const TOML_PAIR =
  /^(?:[A-Za-z0-9_-]+|"[^"\n]*"|'[^'\n]*')(?:[ \t]*\.[ \t]*(?:[A-Za-z0-9_-]+|"[^"\n]*"|'[^'\n]*'))*[ \t]*=/;
/**
 * What may follow `=` in TOML: a string, an array or inline table, a boolean, or a number
 * or date alone on its line. `host=localhost` (INI) and `a=1,b=2` are not TOML.
 */
const TOML_VALUE =
  /^[ \t]*(?:["'[{]|(?:true|false|[+-]?(?:inf|nan)|[+-]?[0-9][0-9_:.eE+\-TZtz ]*?)[ \t]*(?:#.*)?$)/;
/** Flow YAML that JSON refuses: a bare key (`{a: 1}`) or a bare word in a list (`[a, b]`). */
const FLOW_YAML = /^(?:\{\s*([A-Za-z_][\w-]*)\s*:|\[\s*([A-Za-z_][\w-]*)\s*[,\]])/;
const JSON_WORDS = new Set(['true', 'false', 'null']);
const YAML_START =
  /^(?:---|%YAML|-(?:[ \t]|$)|(?:[^\s#:'"{[\]][^:\n]*|"[^"\n]*"|'[^'\n]*'):(?:[ \t]|$))/;

/** The first lines of the sample that carry something: blank lines and comments left out. */
function significantLines(sample: string, comment?: string): string[] {
  const lines: string[] = [];
  for (const line of sample.split(/\r\n|\r|\n/)) {
    const trimmed = line.trim();
    if (trimmed !== '' && (comment === undefined || !trimmed.startsWith(comment))) lines.push(line);
    if (lines.length >= DATA_LIMITS.detectLines) break;
  }
  return lines;
}

/** A `key = value` line whose value reads as TOML. */
function tomlPair(line: string): boolean {
  const match = TOML_PAIR.exec(line);
  return match !== null && TOML_VALUE.test(line.slice(match[0].length));
}

function parses(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * The format of a source text (spec § 2.5), from linear checks on its first 64 KB, in
 * this order: XML, JSON, JSON Lines, TOML, YAML, CSV / TSV. An extension that names one
 * format decides when its own check passes too. `undefined`: « Format non reconnu ».
 */
export function detectFormat(text: string, fileName?: string): Detection | undefined {
  const sample = text
    .slice(0, DATA_LIMITS.detectChars)
    .replace(/^\u{feff}/u, '')
    .trimStart();
  if (sample === '') return undefined;
  const complete = text.length <= DATA_LIMITS.detectChars;
  const checks = new FormatChecks(sample, complete);
  const fromName = formatOfFileName(fileName);
  if (fromName !== undefined && checks.looksLike(fromName)) {
    return { format: fromName, byExtension: true };
  }
  const format = checks.first();
  return format === undefined ? undefined : { format, byExtension: false };
}

class FormatChecks {
  constructor(
    private readonly sample: string,
    private readonly complete: boolean,
  ) {}

  /** The first format of the order of spec § 2.5 whose check passes. */
  first(): DataFormatId | undefined {
    if (this.xml()) return 'xml';
    if (this.bracketed()) {
      // A cut sample cannot be parsed: a `[table]` header is the only other reading.
      if (this.complete && parses(this.sample)) return 'json';
      if (this.jsonLines()) return 'jsonl';
      if (!this.complete && !this.toml()) return 'json';
      if (this.flowYaml() && !this.toml(true)) return 'yaml';
    }
    if (this.toml(true)) return 'toml';
    if (this.yaml()) return this.tableOverYaml() ?? 'yaml';
    // A broken JSON stays JSON, so that the reader can show where it breaks.
    return this.delimited() ?? (this.bracketed() ? 'json' : undefined);
  }

  /** Whether the text could be in the format a file name gives (checks 2 and 3 widened). */
  looksLike(format: DataFormatId): boolean {
    switch (format) {
      case 'xml':
        return this.xml();
      case 'json':
      case 'jsonl':
        return this.bracketed();
      case 'toml':
        return this.toml();
      case 'yaml':
        // JSON is YAML too: a `.yaml` file of flow style stays YAML.
        return this.yaml() || this.bracketed();
      case 'csv':
      case 'tsv':
        return !this.xml() && !this.bracketed();
    }
  }

  private xml(): boolean {
    return XML_START.test(this.sample);
  }

  private bracketed(): boolean {
    return this.sample.startsWith('{') || this.sample.startsWith('[');
  }

  /** At least 2 lines, each a JSON value that starts with `{` or `[`. */
  private jsonLines(): boolean {
    const lines = significantLines(this.sample);
    // The last line of a cut sample may be cut too.
    const whole = this.complete ? lines : lines.slice(0, -1);
    return whole.length >= 2 && whole.every((line) => /^\s*[{[]/.test(line) && parses(line));
  }

  /**
   * Every line at the left edge is a `[table]` header or a `key = value` pair.
   * @param withPair at least one pair too: a lone `[x]` is TOML only by its extension.
   */
  private toml(withPair = false): boolean {
    const edge = significantLines(this.sample, '#').filter((line) => /^[^\s\]}]/.test(line));
    return (
      edge.length > 0 &&
      (!withPair || edge.some((line) => !TOML_HEADER.test(line))) &&
      edge.every((line) => TOML_HEADER.test(line) || tomlPair(line))
    );
  }

  /**
   * A whole text that JSON refuses but that reads as flow YAML (`{a: 1}`, `[a, b]`): it
   * also ends on the bracket it opened with (an INI file goes on after its `[section]`).
   */
  private flowYaml(): boolean {
    const match = FLOW_YAML.exec(this.sample);
    const word = match?.[1] ?? match?.[2];
    const closing = this.sample.startsWith('{') ? '}' : ']';
    return (
      this.complete &&
      word !== undefined &&
      !JSON_WORDS.has(word) &&
      this.sample.trimEnd().endsWith(closing)
    );
  }

  /**
   * A table whose first line happens to hold `: ` (`Note: a,b`): CSV when the lines split
   * evenly and the first key holds the delimiter, or no line after the first looks like YAML.
   */
  private tableOverYaml(): DataFormatId | undefined {
    const table = this.delimited();
    if (table === undefined) return undefined;
    const delimiter = table === 'tsv' ? '\t' : detectDelimiter(this.sample).delimiter;
    const [first = '', ...rest] = significantLines(this.sample, '#');
    const key = first.slice(0, first.indexOf(':'));
    const yamlAfter = rest.some((line) => /^\s/.test(line) || YAML_START.test(line));
    return key.includes(delimiter) || !yamlAfter ? table : undefined;
  }

  private yaml(): boolean {
    const first = significantLines(this.sample, '#')[0] ?? '';
    return YAML_START.test(first);
  }

  /** At least 2 lines that split into the same number of fields (more than one). */
  private delimited(): DataFormatId | undefined {
    const guess = detectDelimiter(this.sample);
    if (!guess.consistent || guess.lines < 2) return undefined;
    return guess.delimiter === '\t' ? 'tsv' : 'csv';
  }
}
