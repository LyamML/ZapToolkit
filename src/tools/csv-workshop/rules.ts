import type { ProblemSummary, SaveTarget, TableSummary } from '../../engines/csv/CsvWorkshop';
import { isBlank, type ColumnProfile } from '../../engines/csv/profile/ColumnProfiler';
import { classifyValue, inFamily } from '../../engines/csv/profile/ValueClassifier';

/** What the button of a problem does: go to its line, show its rows or its column. */
export type ProblemAction =
  | { readonly kind: 'line'; readonly row: number; readonly column: number }
  | { readonly kind: 'rows'; readonly set: string }
  | { readonly kind: 'column'; readonly column: number };

/** The action of a problem: one place leads there, several rows are filtered. */
export function actionOf(problem: ProblemSummary): ProblemAction | undefined {
  const first = problem.first;
  if (first === undefined) return undefined;
  if (first.row < 0) return { kind: 'column', column: first.column };
  if (problem.rowCount > 1) return { kind: 'rows', set: problem.kind };
  return { kind: 'line', row: first.row, column: first.column };
}

/** Width of a column before the user changes it: narrow for numbers, wide for texts. */
export function defaultWidth(profile: ColumnProfile | undefined): number {
  if (profile === undefined) return 160;
  // « Nombre · 1 hors type » is read whole under the name.
  const typeLine = profile.outOfType > 0 ? 176 : 0;
  if (profile.type === 'number' || profile.type === 'boolean') return Math.max(128, typeLine);
  if (profile.type === 'date') return Math.max(150, typeLine);
  return 200;
}

/** Whether a cell holds a value out of its column's type (spec § 2.5). */
export function isOutOfType(text: string, profile: ColumnProfile, naAsEmpty: boolean): boolean {
  if (profile.family === undefined || isBlank(text, naAsEmpty)) return false;
  return !inFamily(classifyValue(text).kind, profile.family);
}

/** The name of what is saved: the file's own, with the extension of the format. */
export function outputName(summary: TableSummary, target: SaveTarget, pastedName: string): string {
  const name = summary.name ?? `${pastedName}.csv`;
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  if (target === 'json') return `${base}.json`;
  if (target === 'excel-fr') return `${base}.csv`;
  return dot > 0 ? name : `${name}.csv`;
}
