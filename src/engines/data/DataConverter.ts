import { utf8Length } from '../json/JsonParser';
import { CsvReader } from './csv/CsvReader';
import { CsvWriter } from './csv/CsvWriter';
import { DataError } from './DataError';
import { formatInfo, isPairAllowed, type DataFormatId } from './DataFormat';
import { DATA_LIMITS, type DataLimits } from './DataLimits';
import {
  DEFAULT_READ_OPTIONS,
  type ReadOptionsByFormat,
  type WriteOptionsByFormat,
  type WriteTarget,
} from './DataOptions';
import { detectFormat } from './FormatDetector';
import type { FormatReader, ReadResult, ReadStats } from './FormatReader';
import type { FormatWriter } from './FormatWriter';
import { JsonDataReader } from './json/JsonDataReader';
import { JsonDataWriter, JsonLinesWriter } from './json/JsonDataWriter';
import { JsonLinesReader } from './json/JsonLinesReader';
import { LossLog, type Loss } from './model/Loss';
import { treeDepth } from './model/ValueTree';
import { TomlWriter } from './toml/TomlWriter';
import { XmlWriter } from './xml/XmlWriter';
import { YamlWriter } from './yaml/YamlWriter';

/** What the page asks for (spec § 2.1, step 3). */
export interface DataConvertRequest {
  readonly text: string;
  /** The format of « De », or `auto` while the user has not chosen it (spec A6). */
  readonly from: DataFormatId | 'auto';
  /** The name of the file opened, if any: its extension settles a doubtful detection. */
  readonly fileName?: string;
  /** The « Lecture » settings of each format; a missing format takes its defaults. */
  readonly read?: Partial<ReadOptionsByFormat>;
  readonly to: WriteTarget;
}

/** What a conversion gives the page. */
export interface DataConversion {
  readonly text: string;
  /** The format the source was read as. */
  readonly from: DataFormatId;
  /** The source format was detected, not chosen (the « détecté » badge). */
  readonly detected: boolean;
  /** Losses of reading, then of writing, merged by kind (spec § 2.7). */
  readonly losses: readonly Loss[];
  /** What the reader learnt, and the depth of the tree. */
  readonly stats: ReadStats & { readonly depth: number };
  /** CSV and TSV targets: rows and columns written. */
  readonly output: { readonly rows?: number; readonly columns?: number };
}

type ReaderOf<F extends DataFormatId> = FormatReader<ReadOptionsByFormat[F]>;
type Readers = { [F in DataFormatId]?: ReaderOf<F> };
type Writers = { readonly [F in DataFormatId]: FormatWriter<WriteOptionsByFormat[F]> };
type TargetOf<F extends DataFormatId> = {
  [K in F]: { readonly format: K; readonly options: WriteOptionsByFormat[K] };
}[F];

/** How each reader is obtained: the three that need a library are separate files (D-065 § 2). */
export type ReaderLoaders = {
  readonly [F in DataFormatId]: (limits: DataLimits) => Promise<ReaderOf<F>>;
};

export const READER_LOADERS: ReaderLoaders = {
  csv: (limits) => Promise.resolve(new CsvReader(limits)),
  tsv: (limits) => Promise.resolve(new CsvReader(limits)),
  json: (limits) => Promise.resolve(new JsonDataReader(limits)),
  jsonl: (limits) => Promise.resolve(new JsonLinesReader(limits)),
  yaml: async (limits) => {
    const { YamlReader } = await import('./yaml/YamlReader');
    return new YamlReader(limits);
  },
  xml: async (limits) => {
    const { XmlReader } = await import('./xml/XmlReader');
    return new XmlReader(limits);
  },
  toml: async (limits) => {
    const { TomlReader } = await import('./toml/TomlReader');
    return new TomlReader(limits);
  },
};

interface CachedRead {
  readonly text: string;
  readonly key: string;
  readonly result: ReadResult;
  readonly depth: number;
}

/**
 * Converts a text from one data format to another through the common tree (spec § 6):
 * checks the size, detects the source unless it was chosen, reads it with the reader of
 * its format, then writes the tree with the writer of the target. The last reading is
 * kept, so that a change of « Sortie » only writes again (spec § 2.1, step 4).
 */
export class DataConverter {
  private readonly readers: Readers = {};
  private readonly writers: Writers;
  private cache: CachedRead | undefined;

  constructor(
    private readonly limits: DataLimits = DATA_LIMITS,
    private readonly loaders: ReaderLoaders = READER_LOADERS,
  ) {
    const json = new JsonDataWriter(limits);
    const csv = new CsvWriter(limits);
    this.writers = {
      csv,
      tsv: csv,
      json,
      jsonl: new JsonLinesWriter(limits),
      yaml: new YamlWriter(limits),
      xml: new XmlWriter(limits),
      toml: new TomlWriter(limits),
    };
  }

  /**
   * Loads the reader the request needs, once.
   * @throws DataError `reader-unavailable` when its file cannot be loaded.
   */
  async prepare(request: Pick<DataConvertRequest, 'text' | 'from' | 'fileName'>): Promise<void> {
    const format =
      request.from === 'auto' ? detectFormat(request.text, request.fileName)?.format : request.from;
    if (format !== undefined) await this.load(format);
  }

  private async load(format: DataFormatId): Promise<void> {
    if (this.readers[format] !== undefined) return;
    try {
      const reader = await this.loaders[format](this.limits);
      (this.readers as Record<DataFormatId, unknown>)[format] = reader;
    } catch {
      throw new DataError('reader-unavailable');
    }
  }

  /**
   * Converts; the reader of the source must be loaded first ({@link prepare}).
   * @throws DataError for an empty or too large text, an unknown or same format, a source
   * that does not read, or a tree the target cannot hold.
   */
  convert(request: DataConvertRequest): DataConversion {
    const { text } = request;
    if (text.trim() === '') throw new DataError('empty');
    const bytes = utf8Length(text);
    if (bytes > this.limits.maxBytes) {
      throw new DataError('too-large', { bytes, limit: this.limits.maxBytes });
    }
    const detection = request.from === 'auto' ? detectFormat(text, request.fileName) : undefined;
    const from = request.from === 'auto' ? detection?.format : request.from;
    if (from === undefined) throw new DataError('unknown-format');
    if (!isPairAllowed(from, request.to.format)) throw new DataError('same-format');
    const limit = formatInfo(from).rich ? this.limits.maxBytesRich : this.limits.maxBytes;
    if (bytes > limit) throw new DataError('too-large', { bytes, limit });
    const read = this.readAs(from, text, request.read?.[from] ?? DEFAULT_READ_OPTIONS[from]);
    const written = this.writeAs(read, request.to);
    const losses = new LossLog();
    losses.addAll(read.result.losses);
    losses.addAll(written.losses);
    const output: { rows?: number; columns?: number } = {};
    if (written.rows !== undefined) output.rows = written.rows;
    if (written.columns !== undefined) output.columns = written.columns;
    return {
      text: written.text,
      from,
      detected: detection !== undefined,
      losses: losses.list(),
      stats: { ...read.result.stats, depth: read.depth },
      output,
    };
  }

  private readAs<F extends DataFormatId>(
    format: F,
    text: string,
    options: ReadOptionsByFormat[F],
  ): CachedRead {
    const key = `${format}:${JSON.stringify(options)}`;
    if (this.cache?.key === key && this.cache.text === text) return this.cache;
    const reader: ReaderOf<F> | undefined = this.readers[format];
    if (reader === undefined) throw new DataError('reader-unavailable');
    // Forget the previous reading first: a failure must not leave it standing for this text.
    this.cache = undefined;
    const result = reader.read(text, options);
    this.cache = { text, key, result, depth: treeDepth(result.tree) };
    return this.cache;
  }

  private writeAs<F extends DataFormatId>(read: CachedRead, target: TargetOf<F>) {
    const writer = this.writers[target.format] as FormatWriter<WriteOptionsByFormat[F]>;
    return writer.write(read.result.tree, target.options);
  }
}
