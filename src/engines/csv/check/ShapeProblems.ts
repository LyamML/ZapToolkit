import type { ColumnProfile } from '../profile/ColumnProfiler';
import { hasEdgeSpace } from '../profile/ColumnProfiler';
import type { CsvScan, LineEndingCounts } from '../read/TolerantCsvScanner';
import type { CsvTable } from '../table/CsvTable';

export type ShapeProblemKind =
  | 'unclosed-quote'
  | 'text-after-quote'
  | 'short-row'
  | 'long-row'
  | 'empty-header'
  | 'duplicate-header'
  | 'empty-lines'
  | 'edge-spaces'
  | 'invisible'
  | 'mixed-line-endings';

/** What stops an import (red in the list) or only deserves a look. */
export type ProblemSeverity = 'error' | 'warning';

/** Where « Aller à la ligne » leads: a row, its line in the file, the cell in question. */
export interface ProblemPlace {
  /** The row, from 0; -1 for the header. */
  readonly row: number;
  readonly line: number;
  readonly column: number;
}

/**
 * A fault of form found while reading (spec § 2.4): never blocking, each one leads to its
 * line or to the rows it concerns.
 */
export interface ShapeProblem {
  readonly kind: ShapeProblemKind;
  readonly severity: ProblemSeverity;
  /** Rows, cells, characters or line breaks, as the kind says. */
  readonly count: number;
  /** The rows concerned, for « Voir ces lignes ». */
  readonly rows: readonly number[];
  readonly first?: ProblemPlace;
  /** Short or long rows: the cells the first one has, and the cells of the header. */
  readonly cells?: { readonly found: number; readonly expected: number };
  /** Columns concerned: empty or repeated headers, spaces by column. */
  readonly columns?: readonly {
    readonly column: number;
    readonly name: string;
    readonly original?: string;
    readonly count?: number;
  }[];
  readonly lineEndings?: LineEndingCounts;
}

/**
 * Characters a reader cannot see or that turn text around: controls (tab, line breaks
 * apart), zero-width ones, bidirectional marks and isolates, a BOM inside the text.
 */
const INVISIBLE_RANGES: readonly (readonly [number, number])[] = [
  [0x00, 0x08],
  [0x0b, 0x0c],
  [0x0e, 0x1f],
  [0x7f, 0x7f],
  [0x200b, 0x200f],
  [0x202a, 0x202e],
  [0x2060, 0x2064],
  [0x2066, 0x2069],
  [0xfeff, 0xfeff],
];
const hex = (code: number): string => code.toString(16).padStart(4, '0');
const INVISIBLE = new RegExp(
  `[${INVISIBLE_RANGES.map(([from, to]) => `\\u${hex(from)}-\\u${hex(to)}`).join('')}]`,
  'gu',
);

const SEVERITY: Readonly<Record<ShapeProblemKind, ProblemSeverity>> = {
  'unclosed-quote': 'error',
  'text-after-quote': 'error',
  'short-row': 'error',
  'long-row': 'error',
  'empty-header': 'error',
  'duplicate-header': 'error',
  'empty-lines': 'warning',
  'edge-spaces': 'warning',
  invisible: 'warning',
  'mixed-line-endings': 'warning',
};

/** Every fault of form of a table, errors first, in the order of the spec's list. */
export function findShapeProblems(
  scan: CsvScan,
  table: CsvTable,
  profiles: readonly ColumnProfile[],
): ShapeProblem[] {
  const problems: (ShapeProblem | undefined)[] = [
    ...quoteFaults(scan, table),
    ...rowLengths(table),
    ...headerFaults(table),
    emptyLines(table),
    edgeSpaces(table, profiles),
    invisible(scan, table),
    mixedLineEndings(scan.lineEndings),
  ];
  return problems.filter((problem): problem is ShapeProblem => problem !== undefined);
}

function problem(
  kind: ShapeProblemKind,
  rest: Omit<ShapeProblem, 'kind' | 'severity'>,
): ShapeProblem {
  return { kind, severity: SEVERITY[kind], ...rest };
}

function quoteFaults(scan: CsvScan, table: CsvTable): ShapeProblem[] {
  const found: ShapeProblem[] = [];
  for (const kind of ['unclosed-quote', 'text-after-quote'] as const) {
    const faults = scan.faults.filter((fault) => fault.kind === kind);
    const first = faults[0];
    if (first === undefined) continue;
    const rows = unique(faults.map((fault) => table.rowOf(fault.record)).filter((row) => row >= 0));
    found.push(
      problem(kind, {
        count: faults.length,
        rows,
        first: { row: table.rowOf(first.record), line: first.line, column: first.cell },
      }),
    );
  }
  return found;
}

function rowLengths(table: CsvTable): ShapeProblem[] {
  const short: number[] = [];
  const long: number[] = [];
  for (let row = 0; row < table.rowCount; row += 1) {
    const cells = table.cellsIn(row);
    if (cells === 1 && table.cell(row, 0) === '') continue; // an empty line, apart
    if (cells < table.columnCount) short.push(row);
    else if (cells > table.columnCount) long.push(row);
  }
  const found: ShapeProblem[] = [];
  for (const [kind, rows] of [
    ['short-row', short],
    ['long-row', long],
  ] as const) {
    const row = rows[0];
    if (row === undefined) continue;
    const cells = table.cellsIn(row);
    found.push(
      problem(kind, {
        count: rows.length,
        rows,
        first: {
          row,
          line: table.line(row),
          column: Math.min(cells, table.columnCount - 1),
        },
        cells: { found: cells, expected: table.columnCount },
      }),
    );
  }
  return found;
}

function headerFaults(table: CsvTable): ShapeProblem[] {
  const empty = table.renamed.filter((column) => column.original === '');
  const repeated = table.renamed.filter((column) => column.original !== '');
  const found: ShapeProblem[] = [];
  for (const [kind, columns] of [
    ['empty-header', empty],
    ['duplicate-header', repeated],
  ] as const) {
    const first = columns[0];
    if (first === undefined) continue;
    found.push(
      problem(kind, {
        count: columns.length,
        rows: [],
        first: { row: -1, line: 1, column: first.column },
        columns: columns.map(({ column, name, original }) => ({ column, name, original })),
      }),
    );
  }
  return found;
}

function emptyLines(table: CsvTable): ShapeProblem | undefined {
  const rows: number[] = [];
  for (let row = 0; row < table.rowCount; row += 1) {
    if (table.cellsIn(row) === 1 && table.cell(row, 0) === '') rows.push(row);
  }
  const row = rows[0];
  if (row === undefined) return undefined;
  return problem('empty-lines', {
    count: rows.length,
    rows,
    first: { row, line: table.line(row), column: 0 },
  });
}

function edgeSpaces(table: CsvTable, profiles: readonly ColumnProfile[]): ShapeProblem | undefined {
  const columns = profiles
    .filter((profile) => profile.edgeSpaces > 0)
    .map((profile) => ({ column: profile.column, name: profile.name, count: profile.edgeSpaces }))
    .sort((a, b) => b.count - a.count);
  if (columns.length === 0) return undefined;
  const rows: number[] = [];
  for (let row = 0; row < table.rowCount; row += 1) {
    for (const { column } of columns) {
      if (hasEdgeSpace(table.cell(row, column))) {
        rows.push(row);
        break;
      }
    }
  }
  const row = rows[0] ?? 0;
  const column =
    columns.find(({ column: index }) => hasEdgeSpace(table.cell(row, index)))?.column ?? 0;
  return problem('edge-spaces', {
    count: columns.reduce((sum, entry) => sum + entry.count, 0),
    rows,
    first: { row, line: table.line(row), column },
    columns,
  });
}

function invisible(scan: CsvScan, table: CsvTable): ShapeProblem | undefined {
  let count = 0;
  const records = new Set<number>();
  for (const match of scan.text.matchAll(INVISIBLE)) {
    count += 1;
    records.add(recordAt(scan.recordStart, match.index));
  }
  if (count === 0) return undefined;
  const rows = [...records].map((record) => table.rowOf(record)).filter((row) => row >= 0);
  const row = rows[0];
  return problem('invisible', {
    count,
    rows,
    ...(row === undefined
      ? { first: { row: -1, line: 1, column: 0 } }
      : { first: { row, line: table.line(row), column: invisibleColumn(table, row) } }),
  });
}

function invisibleColumn(table: CsvTable, row: number): number {
  const test = new RegExp(INVISIBLE.source, 'u');
  for (let column = 0; column < table.columnCount; column += 1) {
    if (test.test(table.cell(row, column))) return column;
  }
  return 0;
}

function mixedLineEndings(endings: LineEndingCounts): ShapeProblem | undefined {
  const kinds = [endings.crlf, endings.lf, endings.cr].filter((count) => count > 0);
  if (kinds.length < 2) return undefined;
  return problem('mixed-line-endings', {
    count: Math.min(...kinds),
    rows: [],
    lineEndings: endings,
  });
}

/** The record a place of the text is in: the last record that starts at or before it. */
function recordAt(starts: Uint32Array, offset: number): number {
  let low = 0;
  let high = starts.length - 2;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((starts[middle] ?? 0) <= offset) low = middle;
    else high = middle - 1;
  }
  return low;
}

function unique(rows: readonly number[]): number[] {
  return [...new Set(rows)];
}
