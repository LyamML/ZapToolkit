import type { DataFormatId } from './DataFormat';

/** The delimiters of the lists; any other single character is allowed too (« autre »). */
export const DELIMITERS = [',', ';', '\t', '|'] as const;

export type LineEnding = 'lf' | 'crlf';

/** What an empty CSV cell becomes (D-065 § 3): `""` by default. */
export type EmptyCells = 'empty-string' | 'null' | 'omit';

/** Rows as objects keyed by the header (default) or as arrays of cells. */
export type RowShape = 'objects' | 'arrays';

export interface DelimitedReadOptions {
  /** `auto` detects among `, ; tab |` (spec § 2.3); otherwise one character. */
  readonly delimiter: string;
  /** The first line names the columns. */
  readonly header: boolean;
  /** Spaces around each cell removed. */
  readonly trim: boolean;
  readonly skipEmptyLines: boolean;
  /** Numbers, booleans and `null` written exactly as JSON writes them (spec § 2.2). */
  readonly guessTypes: boolean;
  readonly emptyCells: EmptyCells;
  /** `a.b` headers make nested objects; off by default (question 7). */
  readonly nestHeaders: boolean;
  readonly shape: RowShape;
}

export interface XmlReadOptions {
  /** Every child element becomes an array, even when it appears once. */
  readonly alwaysArray: boolean;
  /** Off by default: XML has no types (question 7). */
  readonly guessTypes: boolean;
  /** Spaces at both ends of a text kept. */
  readonly keepWhitespace: boolean;
}

/** Formats read with no setting. */
export type NoOptions = Readonly<Record<string, never>>;

export interface ReadOptionsByFormat {
  readonly csv: DelimitedReadOptions;
  readonly tsv: DelimitedReadOptions;
  readonly json: NoOptions;
  readonly jsonl: NoOptions;
  readonly yaml: NoOptions;
  readonly xml: XmlReadOptions;
  readonly toml: NoOptions;
}

export interface DelimitedWriteOptions {
  readonly delimiter: string;
  /** `needed`: only cells with a delimiter, a quote, a line break or edge spaces. */
  readonly quote: 'needed' | 'always';
  /** A UTF-8 byte order mark first, for Excel. */
  readonly bom: boolean;
  readonly header: boolean;
  readonly lineEnding: LineEnding;
  /** An apostrophe before a text that starts with `= + - @`, a tab or a carriage return. */
  readonly formulaGuard: boolean;
}

export type JsonIndentChoice = 2 | 4 | 'tab' | 'minify';

export interface JsonWriteOptions {
  readonly indent: JsonIndentChoice;
  readonly sortKeys: boolean;
  readonly lineEnding: LineEnding;
}

export interface JsonLinesWriteOptions {
  readonly sortKeys: boolean;
  readonly lineEnding: LineEnding;
}

export interface YamlWriteOptions {
  readonly indent: 2 | 4;
  readonly sortKeys: boolean;
  /** Long texts folded on several lines (`>-`), off by default. */
  readonly foldLongText: boolean;
  readonly lineEnding: LineEnding;
}

export interface XmlWriteOptions {
  /** The element that wraps a JSON with no single root key (§ 9). */
  readonly rootName: string;
  readonly declaration: boolean;
  readonly indent: JsonIndentChoice;
  readonly lineEnding: LineEnding;
}

export interface TomlWriteOptions {
  /** `drop`: a `null` in an object is left out (and reported); `error`: refused. */
  readonly nulls: 'drop' | 'error';
  readonly lineEnding: LineEnding;
}

export interface WriteOptionsByFormat {
  readonly csv: DelimitedWriteOptions;
  readonly tsv: DelimitedWriteOptions;
  readonly json: JsonWriteOptions;
  readonly jsonl: JsonLinesWriteOptions;
  readonly yaml: YamlWriteOptions;
  readonly xml: XmlWriteOptions;
  readonly toml: TomlWriteOptions;
}

/** A target and its settings, kept together so that they always match. */
export type WriteTarget = {
  readonly [F in DataFormatId]: { readonly format: F; readonly options: WriteOptionsByFormat[F] };
}[DataFormatId];

const DELIMITED_READ: DelimitedReadOptions = {
  delimiter: 'auto',
  header: true,
  trim: false,
  skipEmptyLines: true,
  guessTypes: true,
  emptyCells: 'empty-string',
  nestHeaders: false,
  shape: 'objects',
};

export const DEFAULT_READ_OPTIONS: ReadOptionsByFormat = {
  csv: DELIMITED_READ,
  tsv: { ...DELIMITED_READ, delimiter: '\t' },
  json: {},
  jsonl: {},
  yaml: {},
  xml: { alwaysArray: false, guessTypes: false, keepWhitespace: false },
  toml: {},
};

const DELIMITED_WRITE: DelimitedWriteOptions = {
  delimiter: ',',
  quote: 'needed',
  bom: false,
  header: true,
  lineEnding: 'lf',
  formulaGuard: true,
};

export const DEFAULT_WRITE_OPTIONS: WriteOptionsByFormat = {
  csv: DELIMITED_WRITE,
  tsv: { ...DELIMITED_WRITE, delimiter: '\t' },
  json: { indent: 2, sortKeys: false, lineEnding: 'lf' },
  jsonl: { sortKeys: false, lineEnding: 'lf' },
  yaml: { indent: 2, sortKeys: false, foldLongText: false, lineEnding: 'lf' },
  xml: { rootName: 'root', declaration: true, indent: 2, lineEnding: 'lf' },
  toml: { nulls: 'drop', lineEnding: 'lf' },
};

/** The default target settings of a format. */
export function defaultTarget<F extends DataFormatId>(
  format: F,
): { readonly format: F; readonly options: WriteOptionsByFormat[F] } {
  return { format, options: DEFAULT_WRITE_OPTIONS[format] };
}

/** « Pour Excel (FR) » (spec A4): `;`, UTF-8 BOM and CRLF, nothing hidden. */
export const EXCEL_FR = { delimiter: ';', bom: true, lineEnding: 'crlf' } as const;

/** The CSV settings with « Pour Excel (FR) » applied. */
export function withExcelFr(options: DelimitedWriteOptions): DelimitedWriteOptions {
  return { ...options, ...EXCEL_FR };
}

/** Whether the three settings of « Pour Excel (FR) » are all on: the box stays ticked. */
export function isExcelFr(options: DelimitedWriteOptions): boolean {
  return (
    options.delimiter === EXCEL_FR.delimiter &&
    options.bom === EXCEL_FR.bom &&
    options.lineEnding === EXCEL_FR.lineEnding
  );
}

/** A delimiter the CSV engine accepts: one character, not a quote nor a line break. */
export function isValidDelimiter(delimiter: string): boolean {
  return delimiter.length === 1 && !'"\r\n'.includes(delimiter);
}

/** One setting, for the page to build its panels from (spec § 6, no switch on formats). */
export type OptionField<Key extends string> =
  | { readonly key: Key; readonly kind: 'toggle' }
  | { readonly key: Key; readonly kind: 'choice'; readonly choices: readonly (string | number)[] }
  /** A choice among `choices`, or any single character (« autre »). */
  | { readonly key: Key; readonly kind: 'delimiter'; readonly choices: readonly string[] }
  | { readonly key: Key; readonly kind: 'text'; readonly maxLength: number };

type Fields<T> = readonly OptionField<Extract<keyof T, string>>[];

const DELIMITED_READ_FIELDS: Fields<DelimitedReadOptions> = [
  { key: 'delimiter', kind: 'delimiter', choices: ['auto', ...DELIMITERS] },
  { key: 'header', kind: 'toggle' },
  { key: 'guessTypes', kind: 'toggle' },
  { key: 'emptyCells', kind: 'choice', choices: ['empty-string', 'null', 'omit'] },
  { key: 'nestHeaders', kind: 'toggle' },
  { key: 'shape', kind: 'choice', choices: ['objects', 'arrays'] },
  { key: 'trim', kind: 'toggle' },
  { key: 'skipEmptyLines', kind: 'toggle' },
];

/** The « Lecture » settings of each source format, in the order of the panel. */
export const READ_OPTION_FIELDS: {
  readonly [F in DataFormatId]: Fields<ReadOptionsByFormat[F]>;
} = {
  csv: DELIMITED_READ_FIELDS,
  tsv: DELIMITED_READ_FIELDS,
  json: [],
  jsonl: [],
  yaml: [],
  xml: [
    { key: 'alwaysArray', kind: 'toggle' },
    { key: 'guessTypes', kind: 'toggle' },
    { key: 'keepWhitespace', kind: 'toggle' },
  ],
  toml: [],
};

const LINE_ENDING: OptionField<'lineEnding'> = {
  key: 'lineEnding',
  kind: 'choice',
  choices: ['lf', 'crlf'],
};

const DELIMITED_WRITE_FIELDS: Fields<DelimitedWriteOptions> = [
  { key: 'delimiter', kind: 'delimiter', choices: [...DELIMITERS] },
  { key: 'quote', kind: 'choice', choices: ['needed', 'always'] },
  { key: 'header', kind: 'toggle' },
  { key: 'bom', kind: 'toggle' },
  LINE_ENDING,
  { key: 'formulaGuard', kind: 'toggle' },
];

/** The « Sortie » settings of each target format, in the order of the panel. */
export const WRITE_OPTION_FIELDS: {
  readonly [F in DataFormatId]: Fields<WriteOptionsByFormat[F]>;
} = {
  csv: DELIMITED_WRITE_FIELDS,
  tsv: DELIMITED_WRITE_FIELDS,
  json: [
    { key: 'indent', kind: 'choice', choices: [2, 4, 'tab', 'minify'] },
    { key: 'sortKeys', kind: 'toggle' },
    LINE_ENDING,
  ],
  jsonl: [{ key: 'sortKeys', kind: 'toggle' }, LINE_ENDING],
  yaml: [
    { key: 'indent', kind: 'choice', choices: [2, 4] },
    { key: 'sortKeys', kind: 'toggle' },
    { key: 'foldLongText', kind: 'toggle' },
    LINE_ENDING,
  ],
  xml: [
    { key: 'rootName', kind: 'text', maxLength: 64 },
    { key: 'declaration', kind: 'toggle' },
    { key: 'indent', kind: 'choice', choices: [2, 4, 'tab', 'minify'] },
    LINE_ENDING,
  ],
  toml: [{ key: 'nulls', kind: 'choice', choices: ['drop', 'error'] }, LINE_ENDING],
};

/** `\n` or `\r\n`. */
export function eol(ending: LineEnding): string {
  return ending === 'crlf' ? '\r\n' : '\n';
}
