import { DATA_LIMITS } from './DataLimits';

/** The seven formats of the lists « De » and « Vers » (spec § 1). */
export const DATA_FORMATS = ['csv', 'tsv', 'json', 'jsonl', 'yaml', 'xml', 'toml'] as const;

export type DataFormatId = (typeof DATA_FORMATS)[number];

export interface DataFormatInfo {
  readonly id: DataFormatId;
  /** The name in both languages: format names are not translated (spec § 4). */
  readonly name: string;
  /** Extensions that open as this format, lower case, with the dot. */
  readonly extensions: readonly string[];
  /** The extension of a saved file. */
  readonly extension: string;
  /** MIME type of a saved file. */
  readonly mimeType: string;
  /** Size limit of a source in this format, in UTF-8 bytes (D-065 § 5). */
  readonly maxBytes: number;
  /** YAML and XML: they cost more to read, so their limit is `maxBytesRich`. */
  readonly rich: boolean;
  /** CSV and TSV: one engine, a delimiter preset (spec § 1, question 5). */
  readonly delimited: boolean;
}

const INFO: Readonly<Record<DataFormatId, DataFormatInfo>> = {
  csv: {
    id: 'csv',
    name: 'CSV',
    extensions: ['.csv', '.txt'],
    extension: '.csv',
    mimeType: 'text/csv',
    maxBytes: DATA_LIMITS.maxBytes,
    rich: false,
    delimited: true,
  },
  tsv: {
    id: 'tsv',
    name: 'TSV',
    extensions: ['.tsv', '.tab', '.txt'],
    extension: '.tsv',
    mimeType: 'text/tab-separated-values',
    maxBytes: DATA_LIMITS.maxBytes,
    rich: false,
    delimited: true,
  },
  json: {
    id: 'json',
    name: 'JSON',
    extensions: ['.json'],
    extension: '.json',
    mimeType: 'application/json',
    maxBytes: DATA_LIMITS.maxBytes,
    rich: false,
    delimited: false,
  },
  jsonl: {
    id: 'jsonl',
    name: 'JSON Lines',
    extensions: ['.jsonl', '.ndjson'],
    extension: '.jsonl',
    mimeType: 'application/jsonl',
    maxBytes: DATA_LIMITS.maxBytes,
    rich: false,
    delimited: false,
  },
  yaml: {
    id: 'yaml',
    name: 'YAML',
    extensions: ['.yaml', '.yml'],
    extension: '.yaml',
    mimeType: 'application/yaml',
    maxBytes: DATA_LIMITS.maxBytesRich,
    rich: true,
    delimited: false,
  },
  xml: {
    id: 'xml',
    name: 'XML',
    extensions: ['.xml'],
    extension: '.xml',
    mimeType: 'application/xml',
    maxBytes: DATA_LIMITS.maxBytesRich,
    rich: true,
    delimited: false,
  },
  toml: {
    id: 'toml',
    name: 'TOML',
    extensions: ['.toml'],
    extension: '.toml',
    mimeType: 'application/toml',
    maxBytes: DATA_LIMITS.maxBytes,
    rich: false,
    delimited: false,
  },
};

export function formatInfo(id: DataFormatId): DataFormatInfo {
  return INFO[id];
}

export function isDataFormat(value: unknown): value is DataFormatId {
  return typeof value === 'string' && (DATA_FORMATS as readonly string[]).includes(value);
}

/** Every extension the « Ouvrir » dialog accepts (spec § 2.8). */
export const OPEN_EXTENSIONS: readonly string[] = [
  ...new Set(DATA_FORMATS.flatMap((id) => INFO[id].extensions)),
];

/**
 * The format a file name points to, when its extension names only one: `.txt` names none
 * (CSV or TSV), and neither does a name without a known extension.
 */
export function formatOfFileName(name: string | undefined): DataFormatId | undefined {
  const match = /\.[a-z0-9]+$/i.exec(name ?? '');
  if (match === null) return undefined;
  const extension = match[0].toLowerCase();
  const formats = DATA_FORMATS.filter((id) => INFO[id].extensions.includes(extension));
  return formats.length === 1 ? formats[0] : undefined;
}

/**
 * Whether a pair can be converted: every pair but a format to itself, except a delimited
 * text to another delimiter (CSV → CSV, spec A3).
 */
export function isPairAllowed(from: DataFormatId, to: DataFormatId): boolean {
  return from !== to || INFO[from].delimited;
}
