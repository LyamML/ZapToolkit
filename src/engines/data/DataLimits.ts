const MB = 1024 * 1024;

/**
 * Limits of the data formats tool (D-065 § 5, spec § 4). Size is checked before any
 * reading; depth, cells and elements while or before building the tree; the output while
 * it is written. The time limit stops the worker itself (`DataWorkerClient`).
 */
export const DATA_LIMITS = {
  /** CSV, TSV, JSON, JSON Lines, TOML, in UTF-8 bytes. */
  maxBytes: 10 * MB,
  /** YAML and XML cost more to read. */
  maxBytesRich: 5 * MB,
  /** Objects and arrays (elements in XML) nested in each other, in the source. */
  maxDepth: 128,
  /** Cells of a CSV. */
  maxCells: 1_000_000,
  /** Columns of a CSV. */
  maxColumns: 10_000,
  /** One record of a CSV, in characters: an unclosed quote cannot swallow the file. */
  maxLineLength: MB,
  /** Elements of an XML document. */
  maxElements: 500_000,
  /** YAML aliases expanded, merge keys included. */
  maxAliases: 100,
  /** YAML anchors defined: the parser slows down with their number, so they are counted first. */
  maxAnchors: 1000,
  /** The text written, in UTF-8 bytes; also what an expansion of aliases may reach. */
  maxOutputBytes: 50 * MB,
  /** One conversion, then the worker is stopped. */
  timeoutMs: 10_000,
  /** What the detection of the format and of the delimiter looks at. */
  detectChars: 64 * 1024,
  /** Lines the delimiter detection compares. */
  detectLines: 20,
} as const;

export type DataLimits = { readonly [Key in keyof typeof DATA_LIMITS]: number };
