import type { Loss } from './model/Loss';
import type { ValueNode } from './model/ValueTree';

export interface WriteResult {
  readonly text: string;
  readonly losses: readonly Loss[];
  /** Delimited text: rows written (the header not counted) and columns. */
  readonly rows?: number;
  readonly columns?: number;
}

/**
 * Writes the common tree in one format (Strategy, spec § 6). Every value is escaped for its
 * context, never pasted as it is; writing stops at the output limit.
 * @throws DataError for a value the format cannot hold (E8, E9) or past the output limit.
 */
export interface FormatWriter<Options> {
  write(tree: ValueNode, options: Options): WriteResult;
}
