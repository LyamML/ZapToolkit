const MB = 1024 * 1024;

/**
 * Limits of the JSON workshop (D-053 § 4). Size and depth are checked before the parser
 * builds anything, so a huge or deeply nested text cannot freeze the worker; the time
 * limits stop the worker itself.
 */
export const JSON_LIMITS = {
  /** Text of the document, and of a schema, in UTF-8 bytes. */
  maxBytes: 10 * MB,
  /** Objects and arrays nested in each other. */
  maxDepth: 512,
  /** Reading the text, rewriting it, building types. */
  parseTimeoutMs: 10_000,
  /** One JSONPath query. */
  queryTimeoutMs: 2_000,
  /** Checking against a schema, or building an example (a `pattern` may be crafted). */
  validateTimeoutMs: 5_000,
  /** Children of an object or array shown at once in the tree, then 100 more. */
  treePage: 100,
  /** "Show all" in the tree stops there. */
  treeShowAll: 5_000,
  /** Rows of the table. */
  tableRows: 1_000,
  /** Objects and arrays looked at while searching for the table. */
  tableScan: 100_000,
  /** Schema errors listed. */
  schemaErrors: 200,
} as const;
