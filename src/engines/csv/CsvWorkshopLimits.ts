const MB = 1024 * 1024;

/**
 * Limits of the CSV workshop (spec § 4, question 13), apart from those of the data formats
 * tool (`DATA_LIMITS`): the table stays in the worker as positions in its source text, so a
 * larger file fits. The size is checked before any reading, the cells and columns while
 * reading, the time of each operation by the operation itself (the worker keeps the file).
 */
export const CSV_WORKSHOP_LIMITS = {
  /** A file, in bytes; a pasted text, in UTF-8 bytes. */
  maxBytes: 50 * MB,
  maxCells: 5_000_000,
  maxColumns: 10_000,
  /** One record, in characters: an unclosed quote cannot swallow the file. */
  maxLineLength: MB,
  /** Distinct values counted exactly in a column; past it, « plus de 100 000 ». */
  maxDistinct: 100_000,
  /** Most frequent values of a column (spec § 2.3). */
  topValues: 10,
  /** Values out of the column's type given as examples. */
  outOfTypeExamples: 3,
  /** Share of the non-empty values the main type must reach (question 24). */
  typeShare: 0.95,
  /** One sort, filter or search, then it stops by itself (E5). */
  operationMs: 10_000,
  /** Rows between two looks at the clock. */
  clockEvery: 4096,
  /** Rows of the view sent to the page at once. */
  windowRows: 400,
  /** Characters of a cell sent with a window; the whole value comes on demand. */
  cellPreview: 400,
  /** Text written by a save or a copy, in UTF-8 bytes. */
  maxOutputBytes: 120 * MB,
} as const;

export type CsvWorkshopLimits = { readonly [Key in keyof typeof CSV_WORKSHOP_LIMITS]: number };
