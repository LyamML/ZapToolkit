import type { Loss } from './model/Loss';
import type { ValueNode } from './model/ValueTree';

/** What a reader learnt about the source, for the status line (spec § 3). */
export interface ReadStats {
  /** Delimited text: rows of data (the header not counted) and columns. */
  readonly rows?: number;
  readonly columns?: number;
  /** Delimited text: the delimiter used, and whether it was detected. */
  readonly delimiter?: string;
  readonly delimiterDetected?: boolean;
  /** YAML: documents read. */
  readonly documents?: number;
  /** XML: elements read. */
  readonly elements?: number;
}

export interface ReadResult {
  readonly tree: ValueNode;
  readonly losses: readonly Loss[];
  readonly stats: ReadStats;
}

/**
 * Reads the text of one format into the common tree (Strategy, spec § 6). A reader checks
 * its own limits (depth, cells, elements) and never runs anything found in the text.
 * @throws DataError when the text does not read or passes a limit.
 */
export interface FormatReader<Options> {
  read(text: string, options: Options): ReadResult;
}
