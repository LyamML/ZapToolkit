import { unifiedRows, type UnifiedRow } from '../diff/DiffLayout';
import { TextDiffer } from '../diff/TextDiff';

/** Rows kept for the page: a megabyte of changes is not shown whole. */
export const PREVIEW_ROWS = 200;

/** Unchanged lines shown on each side of a change. */
const CONTEXT = 1;

/** The lines the cleaning changed, before and after, ready to be shown. */
export interface CleanPreview {
  /** Removed lines (their lost parts marked), added lines, and folds of unchanged lines. */
  readonly rows: readonly UnifiedRow[];
  /** The rows there are, whatever was kept. */
  readonly totalRows: number;
  readonly identical: boolean;
}

/**
 * Compares the text with its cleaned form line by line (the diff engine, word by word inside
 * a changed line). Its cost is bounded by the engine; the rows kept are the first ones.
 */
export function previewOf(
  source: string,
  cleaned: string,
  maxRows: number = PREVIEW_ROWS,
): CleanPreview {
  const diff = new TextDiffer({
    ignoreWhitespace: false,
    ignoreCase: false,
    granularity: 'word',
  }).diff(source, cleaned);
  if (diff.identical) return { rows: [], totalRows: 0, identical: true };
  const rows = unifiedRows(diff, { context: CONTEXT, expanded: new Set() });
  return { rows: rows.slice(0, maxRows), totalRows: rows.length, identical: false };
}
