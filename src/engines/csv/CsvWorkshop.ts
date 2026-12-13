import { detectDelimiter } from '../data/csv/DelimiterDetector';
import { DataError } from '../data/DataError';
import { isValidDelimiter } from '../data/DataOptions';
import { decodeBytes, type EncodingChoice, type SourceEncoding } from '../data/text/TextDecoding';
import { utf8Length } from '../json/JsonParser';
import { findDuplicateRows } from './check/DuplicateRows';
import { findShapeProblems, type ShapeProblem } from './check/ShapeProblems';
import { CSV_WORKSHOP_LIMITS, type CsvWorkshopLimits } from './CsvWorkshopLimits';
import { CsvWorkshopError, Deadline } from './CsvWorkshopError';
import { profileColumn, type ColumnIndex, type ColumnProfile } from './profile/ColumnProfiler';
import { TableQuery, type ViewQuery } from './query/TableQuery';
import { scanCsv, type CsvScan, type LineEndingCounts } from './read/TolerantCsvScanner';
import { CsvTable } from './table/CsvTable';
import {
  countGuarded,
  writeCsvParts,
  writeJsonParts,
  Output,
  type WrittenBytes,
  type WrittenParts,
  type ReceivedFormat,
  type WrittenText,
} from './write/TableWriters';

/** The « Lecture » settings (spec A2): how the source is read into a table. */
export interface ReadSettings {
  /** `auto` detects among `, ; tab |`; otherwise one character. */
  readonly delimiter: string;
  /** The first line names the columns. */
  readonly header: boolean;
  /** For a file only; a pasted text is already text. */
  readonly encoding: EncodingChoice;
  /** `NA`, `N/A`, `null` and `-` count as empty cells too. */
  readonly naAsEmpty: boolean;
}

export const DEFAULT_READ_SETTINGS: ReadSettings = {
  delimiter: 'auto',
  header: true,
  encoding: 'auto',
  naAsEmpty: false,
};

/** What is opened: the bytes of a file, or a text pasted or handed over by another tool. */
export type TableSource =
  | { readonly kind: 'bytes'; readonly bytes: Uint8Array; readonly name: string }
  | { readonly kind: 'text'; readonly text: string };

/** A problem of form without its rows, which stay in the worker. */
export type ProblemSummary = Omit<ShapeProblem, 'rows'> & { readonly rowCount: number };

/** What the page learns of a table once it is open (spec § 2.1, step 4). */
export interface TableSummary {
  /** The file's name; nothing for a pasted text. */
  readonly name: string | undefined;
  readonly rows: number;
  readonly columns: number;
  readonly names: readonly string[];
  readonly delimiter: string;
  /** The delimiter was found by the detection, not chosen. */
  readonly delimiterDetected: boolean;
  readonly header: boolean;
  /** How the text was decoded; `undefined` for a pasted text. */
  readonly encoding: SourceEncoding | undefined;
  /** Not UTF-8: read as Windows-1252 (A3). */
  readonly fellBack: boolean;
  readonly received: ReceivedFormat;
  readonly profiles: readonly ColumnProfile[];
  readonly problems: readonly ProblemSummary[];
  /** Rows that repeat an earlier one. */
  readonly duplicates: number;
  /** Empty cells of the grid (rows × columns). */
  readonly emptyCells: number;
}

/** A row of the view, as the grid shows it. */
export interface WindowRow {
  /** The row, from 0: what the page asks about. */
  readonly row: number;
  /** Its line in the file, from 1: the number shown. */
  readonly line: number;
  /** The cells of the columns asked, cut past a few hundred characters. */
  readonly cells: readonly string[];
  /** Cells cut: the whole value comes with `cellValue`. */
  readonly cut: readonly number[];
}

export interface TableWindow {
  /** The view the rows come from: an answer for an older view is dropped by the page. */
  readonly version: number;
  /** The place in the view of the first row. */
  readonly from: number;
  readonly columnFrom: number;
  readonly rows: readonly WindowRow[];
}

export type SaveTarget = 'as-received' | 'excel-fr' | 'json' | 'clipboard';

export interface SaveRequest {
  readonly target: SaveTarget;
  readonly guard: boolean;
  /** Only the rows of the view (a filter or a search is on). */
  readonly viewOnly: boolean;
}

interface OpenTable {
  readonly source: TableSource;
  readonly text: string;
  readonly scan: CsvScan;
  readonly table: CsvTable;
  readonly indexes: readonly ColumnIndex[];
  readonly rowSets: ReadonlyMap<string, Uint8Array>;
  readonly query: TableQuery;
  readonly summary: TableSummary;
  view: Uint32Array | undefined;
  version: number;
}

const BOM = '\u{feff}';

/** Where opening is: a share of the work done (0 to 1), the records read so far. */
export interface OpenProgress {
  readonly done: number;
  readonly rows: number;
}

/**
 * The CSV workshop as the worker runs it (spec § 7, question 18): it keeps one table for the
 * whole session, as positions in its source text, with the classes of its cells; the page
 * only gets the summary, the rows in view and what it saves. Sorting or filtering moves row
 * numbers only. Each sort, filter or search stops by itself past its time (E5): the worker
 * is never stopped, so the file stays open.
 */
export class CsvWorkshop {
  private open: OpenTable | undefined;
  /** The table the last opening replaced, until the page says it is not wanted back. */
  private previous: OpenTable | undefined;

  constructor(
    private readonly limits: CsvWorkshopLimits = CSV_WORKSHOP_LIMITS,
    private readonly clock?: () => number,
  ) {}

  /**
   * Reads a file or a text into the table, which replaces the other only once it is read: a
   * refused file keeps the table open (E1 to E4), and `restorePrevious` brings it back.
   * @throws CsvWorkshopError `too-large`, `not-text`, `empty`, `too-many-cells`,
   *   `too-many-columns`, `line-too-long`.
   */
  openTable(
    source: TableSource,
    settings: ReadSettings = DEFAULT_READ_SETTINGS,
    onProgress: (progress: OpenProgress) => void = () => undefined,
  ): TableSummary {
    const decoded = this.decode(source, settings);
    const text = decoded.text;
    if (text.trim() === '') throw new CsvWorkshopError('empty');
    const chosen = settings.delimiter !== 'auto' && isValidDelimiter(settings.delimiter);
    const delimiter = chosen
      ? settings.delimiter
      : detectDelimiter(text, { tolerant: true }).delimiter;
    const scan = scanCsv(text, {
      delimiter,
      limits: this.limits,
      onProgress: (read, rows) => {
        onProgress({ done: (0.8 * read) / text.length, rows });
      },
    });
    const table = new CsvTable(scan, settings.header);
    const profiles: ColumnProfile[] = [];
    const indexes: ColumnIndex[] = [];
    for (let column = 0; column < table.columnCount; column += 1) {
      const { profile, index } = profileColumn(table, column, {
        naAsEmpty: settings.naAsEmpty,
        limits: this.limits,
      });
      profiles.push(profile);
      indexes.push(index);
      onProgress({ done: 0.8 + (0.15 * (column + 1)) / table.columnCount, rows: table.rowCount });
    }
    const duplicates = findDuplicateRows(table);
    const problems = findShapeProblems(scan, table, profiles);
    const rowSets = new Map<string, Uint8Array>();
    rowSets.set(
      'duplicates',
      flags(table.rowCount, (row) => (duplicates.groupOf[row] ?? -1) >= 0),
    );
    for (const problem of problems) rowSets.set(problem.kind, rowFlags(table.rowCount, problem));
    const summary: TableSummary = {
      name: source.kind === 'bytes' ? source.name : undefined,
      rows: table.rowCount,
      columns: table.columnCount,
      names: table.names,
      delimiter,
      delimiterDetected: !chosen,
      header: table.hasHeader,
      encoding: decoded.encoding,
      fellBack: decoded.fellBack,
      received: { bom: decoded.bom, lineBreak: mainLineBreak(scan.lineEndings) },
      profiles,
      problems: problems.map(({ rows, ...rest }) => ({ ...rest, rowCount: rows.length })),
      duplicates: duplicates.repeats,
      emptyCells: profiles.reduce((sum, profile) => sum + profile.empty, 0),
    };
    this.previous = this.open;
    this.open = {
      source,
      text,
      scan,
      table,
      indexes,
      rowSets,
      query: new TableQuery({ table, indexes, rowSet: (name) => rowSets.get(name) }),
      summary,
      view: undefined,
      version: 0,
    };
    return summary;
  }

  /** Reads the same source again with other settings (A2, A3); a refusal keeps the table. */
  reread(settings: ReadSettings, onProgress?: (progress: OpenProgress) => void): TableSummary {
    const summary = this.openTable(this.current().source, settings, onProgress);
    this.previous = undefined;
    return summary;
  }

  /**
   * « Annuler » an opening: the table it replaced comes back, with its view. Once only.
   * @returns whether there was one.
   */
  restorePrevious(): boolean {
    if (this.previous === undefined) return false;
    this.open = this.previous;
    this.previous = undefined;
    return true;
  }

  /** The page shows the new table: the one before is no longer kept in memory. */
  forgetPrevious(): void {
    this.previous = undefined;
  }

  /**
   * Sorts, filters and searches: the new view replaces the old one only when it is done.
   * @throws CsvWorkshopError `timeout` (E5): the view did not change.
   */
  setView(query: ViewQuery): { readonly version: number; readonly count: number } {
    const open = this.current();
    const view = open.query.run(query, this.deadline());
    const plain = query.sort === undefined && query.filters.length === 0 && query.search === '';
    open.view = plain ? undefined : view;
    open.version += 1;
    return { version: open.version, count: view.length };
  }

  /** Rows `from` to `from + count` of the view, the columns asked only. */
  window(from: number, count: number, columnFrom = 0, columnTo?: number): TableWindow {
    const open = this.current();
    const { table } = open;
    const size = this.viewSize(open);
    const first = clamp(from, 0, size);
    const last = clamp(first + Math.min(count, this.limits.windowRows), first, size);
    const start = clamp(columnFrom, 0, table.columnCount);
    const end = clamp(columnTo ?? table.columnCount, start, table.columnCount);
    const rows: WindowRow[] = [];
    for (let at = first; at < last; at += 1) {
      const row = this.rowAt(open, at);
      const cells: string[] = [];
      const cut: number[] = [];
      for (let column = start; column < end; column += 1) {
        const text = table.cell(row, column);
        if (text.length > this.limits.cellPreview) {
          cells.push(preview(text, this.limits.cellPreview));
          cut.push(column);
        } else {
          cells.push(text);
        }
      }
      rows.push({ row, line: table.line(row), cells, cut });
    }
    return { version: open.version, from: first, columnFrom: start, rows };
  }

  /** The whole value of a cell (the grid shows a few hundred characters). */
  cellValue(row: number, column: number): string {
    const { table } = this.current();
    const inside =
      Number.isInteger(row) &&
      Number.isInteger(column) &&
      row >= 0 &&
      row < table.rowCount &&
      column >= 0 &&
      column < table.columnCount;
    return inside ? table.cell(row, column) : '';
  }

  /** Where a row is in the view, or -1 when a filter hides it. */
  positionOf(row: number): number {
    const open = this.current();
    if (open.view === undefined) return row >= 0 && row < open.table.rowCount ? row : -1;
    return open.view.indexOf(row);
  }

  /** Cells the formula guard would change in what a save would write. */
  guardedCount(viewOnly: boolean): number {
    const open = this.current();
    return countGuarded(open.table, viewOnly ? open.view : undefined);
  }

  /**
   * The text of a save: « Copier le tableau » and the handoffs to the other tools.
   * @throws CsvWorkshopError `output-too-large`.
   */
  save(request: SaveRequest): WrittenText {
    const { output, guarded } = this.written(request);
    return { text: output.toString(), guarded };
  }

  /**
   * A saved file in UTF-8, encoded from the parts written: the worker moves these bytes to
   * the page (a 50 MB table to JSON never becomes a joined string, then a copy of it).
   * @throws CsvWorkshopError `output-too-large`.
   */
  saveFile(request: SaveRequest): WrittenBytes {
    const { output, guarded } = this.written(request);
    return { bytes: output.toBytes(), guarded };
  }

  private written(request: SaveRequest): WrittenParts {
    const open = this.current();
    const rows = request.viewOnly ? open.view : undefined;
    if (request.target === 'json') {
      return { output: writeJsonParts(open.table, rows, this.limits.maxOutputBytes), guarded: 0 };
    }
    if (
      request.target === 'as-received' &&
      rows === undefined &&
      (!request.guard || countGuarded(open.table) === 0)
    ) {
      // Nothing to change: the very text read, so the very bytes, in UTF-8.
      const output = new Output(Number.POSITIVE_INFINITY);
      if (open.summary.received.bom) output.push(BOM);
      output.push(open.text);
      return { output, guarded: 0 };
    }
    return writeCsvParts(open.table, open.summary.received, {
      target: request.target,
      guard: request.guard,
      rows,
      maxOutputBytes: this.limits.maxOutputBytes,
    });
  }

  close(): void {
    this.open = undefined;
    this.previous = undefined;
  }

  private current(): OpenTable {
    if (this.open === undefined) throw new CsvWorkshopError('no-table');
    return this.open;
  }

  private viewSize(open: OpenTable): number {
    return open.view?.length ?? open.table.rowCount;
  }

  private rowAt(open: OpenTable, at: number): number {
    return open.view === undefined ? at : (open.view[at] ?? 0);
  }

  private deadline(): Deadline {
    return new Deadline(this.limits.operationMs, this.clock);
  }

  private decode(
    source: TableSource,
    settings: ReadSettings,
  ): { text: string; encoding: SourceEncoding | undefined; fellBack: boolean; bom: boolean } {
    if (source.kind === 'text') {
      const bytes = utf8Length(source.text);
      if (bytes > this.limits.maxBytes) {
        throw new CsvWorkshopError('too-large', { bytes, limit: this.limits.maxBytes });
      }
      const bom = source.text.startsWith(BOM);
      return {
        text: bom ? source.text.slice(1) : source.text,
        encoding: undefined,
        fellBack: false,
        bom,
      };
    }
    const { bytes } = source;
    const bom =
      (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) ||
      (bytes[0] === 0xff && bytes[1] === 0xfe) ||
      (bytes[0] === 0xfe && bytes[1] === 0xff);
    try {
      const decoded = decodeBytes(bytes, settings.encoding, this.limits.maxBytes);
      // Windows-1252 keeps the three bytes of a UTF-8 mark as text: they are not data.
      const text = decoded.text.startsWith(BOM)
        ? decoded.text.slice(1)
        : decoded.encoding === 'windows-1252' && bom
          ? decoded.text.slice(3)
          : decoded.text;
      return { text, encoding: decoded.encoding, fellBack: decoded.fellBack, bom };
    } catch (error) {
      if (error instanceof DataError && error.code === 'too-large') {
        throw new CsvWorkshopError('too-large', {
          bytes: bytes.length,
          limit: this.limits.maxBytes,
        });
      }
      if (error instanceof DataError && error.code === 'not-text') {
        throw new CsvWorkshopError('not-text');
      }
      throw error;
    }
  }
}

/** The line break most records end with; a line feed for a text of one line. */
function mainLineBreak(endings: LineEndingCounts): ReceivedFormat['lineBreak'] {
  if (endings.crlf >= endings.lf && endings.crlf >= endings.cr && endings.crlf > 0) return '\r\n';
  if (endings.cr > endings.lf) return '\r';
  return '\n';
}

function flags(rows: number, test: (row: number) => boolean): Uint8Array {
  const set = new Uint8Array(rows);
  for (let row = 0; row < rows; row += 1) if (test(row)) set[row] = 1;
  return set;
}

function rowFlags(rows: number, problem: ShapeProblem): Uint8Array {
  const set = new Uint8Array(rows);
  for (const row of problem.rows) set[row] = 1;
  return set;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** The start of a long cell, never ending on the first half of a surrogate pair. */
function preview(text: string, length: number): string {
  const code = text.charCodeAt(length - 1);
  const end = code >= 0xd800 && code <= 0xdbff ? length - 1 : length;
  return text.slice(0, end);
}
