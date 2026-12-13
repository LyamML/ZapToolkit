import { quoteField } from '../../data/csv/CsvWriter';
import { guardFormula } from '../../data/csv/FormulaGuard';
import { encodeJsonString } from '../../data/model/ValueTree';
import { utf8Length } from '../../json/JsonParser';
import { CSV_WORKSHOP_LIMITS } from '../CsvWorkshopLimits';
import { CsvWorkshopError } from '../CsvWorkshopError';
import { classifyValue } from '../profile/ValueClassifier';
import type { CsvTable } from '../table/CsvTable';

const BOM = '\u{feff}';

/** How the file came: what « Enregistrer en CSV » writes again (spec § 2.6, question 15). */
export interface ReceivedFormat {
  readonly bom: boolean;
  /** The line break most records end with. */
  readonly lineBreak: '\r\n' | '\n' | '\r';
}

export type CsvTarget =
  /** The file's own delimiter, BOM and line breaks, in UTF-8. */
  | 'as-received'
  /** `;`, a BOM and CRLF (D-065 § 3). */
  | 'excel-fr'
  /** Tabs, for « Copier le tableau » into a spreadsheet. */
  | 'clipboard';

export interface CsvWriteOptions {
  readonly target: CsvTarget;
  /** The formula guard (D-065 § 3, D-066 § 2): on by default. */
  readonly guard: boolean;
  /** The rows to write, in their order; all of them, in the file's order, when missing. */
  readonly rows?: Uint32Array | undefined;
  /** In UTF-8 bytes. */
  readonly maxOutputBytes?: number;
}

export interface WrittenText {
  readonly text: string;
  /** Cells the formula guard changed. */
  readonly guarded: number;
}

/** A saved file: its UTF-8 bytes, which the worker moves to the page without a copy. */
export interface WrittenBytes {
  readonly bytes: Uint8Array;
  /** Cells the formula guard changed. */
  readonly guarded: number;
}

/** What a writer built, before it becomes one text or one block of bytes. */
export interface WrittenParts {
  readonly output: Output;
  readonly guarded: number;
}

/**
 * A text cell made inert for a spreadsheet; a number (`-12`, `-3,5`) is left as it is, as in
 * the data formats tool, where only texts are guarded.
 */
function guarded(cell: string): string | undefined {
  const guardedText = guardFormula(cell);
  if (guardedText === undefined) return undefined;
  const kind = classifyValue(cell).kind;
  return kind === 'integer' || kind === 'decimal' || kind === 'decimal-comma'
    ? undefined
    : guardedText;
}

/** The row written at a place: the place itself when every row is written in order. */
function rowAt(rows: Uint32Array | undefined, at: number): number {
  return rows === undefined ? at : (rows[at] ?? 0);
}

/**
 * A field quoted only when it must be (delimiter, quote, line break): a record written again
 * for the guard keeps its other cells as they were, spaces at the edges included.
 */
function minimalField(text: string, delimiter: string): string {
  return text.includes(delimiter) || /["\r\n]/.test(text)
    ? `"${text.replaceAll('"', '""')}"`
    : text;
}

/** The line break a record of the source ends with, or nothing for the last one at times. */
function endOf(raw: string): string {
  if (raw.endsWith('\r\n')) return '\r\n';
  if (raw.endsWith('\n')) return '\n';
  return raw.endsWith('\r') ? '\r' : '';
}

/**
 * The text written, counted in UTF-8 bytes once it could near the limit: past it the writing
 * stops (as E13 of the data formats tool), so a save can never build a huge string.
 */
export class Output {
  private readonly parts: string[] = [];
  private units = 0;
  private bytes: number | undefined;

  constructor(private readonly limit: number) {}

  push(text: string): void {
    const { limit } = this;
    this.units += text.length;
    // One UTF-16 unit is at most 3 bytes: the exact count starts only when it may matter.
    if (this.bytes === undefined && this.units * 3 > limit) {
      this.bytes = this.parts.reduce((sum, part) => sum + utf8Length(part), 0);
    }
    if (this.bytes !== undefined) {
      this.bytes += utf8Length(text);
      if (this.bytes > limit) throw new CsvWorkshopError('output-too-large', { limit });
    }
    this.parts.push(text);
  }

  toString(): string {
    return this.parts.join('');
  }

  /**
   * The text in UTF-8, written part by part into one block: no joined string, so a save
   * holds the parts and the bytes, never a third copy.
   */
  toBytes(): Uint8Array {
    const size = this.bytes ?? this.parts.reduce((sum, part) => sum + utf8Length(part), 0);
    const bytes = new Uint8Array(size);
    const encoder = new TextEncoder();
    let at = 0;
    for (const part of this.parts) {
      at += encoder.encodeInto(part, bytes.subarray(at)).written;
    }
    return bytes;
  }
}

/**
 * Writes a table as CSV (spec § 2.6). « As received »: each record is written as it is in
 * the file, so a file opened then saved is the same text; only a record with a cell the
 * formula guard changes is written again, field by field. The other targets write every
 * cell again with their own delimiter.
 * @throws CsvWorkshopError `output-too-large`.
 */
export function writeCsv(
  table: CsvTable,
  received: ReceivedFormat,
  options: CsvWriteOptions,
): WrittenText {
  const { output, guarded: count } = writeCsvParts(table, received, options);
  return { text: output.toString(), guarded: count };
}

/** `writeCsv`, kept in parts for a file written as bytes. */
export function writeCsvParts(
  table: CsvTable,
  received: ReceivedFormat,
  options: CsvWriteOptions,
): WrittenParts {
  return options.target === 'as-received'
    ? writeAsReceived(table, received, options)
    : writeAgain(table, options);
}

function writeAsReceived(
  table: CsvTable,
  received: ReceivedFormat,
  options: CsvWriteOptions,
): WrittenParts {
  const { rows } = options;
  const delimiter = table.delimiter;
  let count = 0;
  /** A record of the source, written again only when the guard changes a cell of it. */
  const record = (raw: string, cells: readonly string[]): string => {
    if (!options.guard) return raw;
    const before = count;
    const fields = cells.map((cell) => {
      const safe = guarded(cell);
      if (safe === undefined) return cell;
      count += 1;
      return safe;
    });
    if (count === before) return raw;
    return fields.map((field) => minimalField(field, delimiter)).join(delimiter) + endOf(raw);
  };
  const out = new Output(options.maxOutputBytes ?? CSV_WORKSHOP_LIMITS.maxOutputBytes);
  if (received.bom) out.push(BOM);
  const header = table.rawHeader();
  if (table.hasHeader && header !== '') out.push(record(header, table.headerCells()));
  const total = rows?.length ?? table.rowCount;
  for (let at = 0; at < total; at += 1) {
    const row = rowAt(rows, at);
    let text = record(table.rawRow(row), table.rowValues(row));
    // A record that ended the file has no line break: it needs one when others follow.
    if (at < total - 1 && endOf(text) === '') text += received.lineBreak;
    out.push(text);
  }
  return { output: out, guarded: count };
}

function writeAgain(table: CsvTable, options: CsvWriteOptions): WrittenParts {
  const excel = options.target === 'excel-fr';
  const delimiter = excel ? ';' : '\t';
  const lineBreak = excel ? '\r\n' : '\n';
  let count = 0;
  const line = (cells: readonly string[]): string =>
    cells
      .map((cell) => {
        const safe = options.guard ? guarded(cell) : undefined;
        if (safe !== undefined) count += 1;
        return quoteField(safe ?? cell, delimiter);
      })
      .join(delimiter) + lineBreak;
  const out = new Output(options.maxOutputBytes ?? CSV_WORKSHOP_LIMITS.maxOutputBytes);
  if (excel) out.push(BOM);
  if (table.hasHeader) out.push(line(table.headerCells()));
  const { rows } = options;
  const total = rows?.length ?? table.rowCount;
  for (let at = 0; at < total; at += 1) {
    out.push(line(table.rowValues(rowAt(rows, at))));
  }
  return { output: out, guarded: count };
}

/** Cells the formula guard would change, for the « Protéger les formules » line of the menu. */
export function countGuarded(table: CsvTable, rows?: Uint32Array): number {
  let count = 0;
  const cells = (values: readonly string[]): void => {
    for (const cell of values) if (guarded(cell) !== undefined) count += 1;
  };
  if (table.hasHeader) cells(table.headerCells());
  const total = rows?.length ?? table.rowCount;
  for (let at = 0; at < total; at += 1) {
    cells(table.rowValues(rowAt(rows, at)));
  }
  return count;
}

/**
 * Writes the rows as a JSON array of objects keyed by the column names (spec § 2.6): every
 * cell a string, written again from its value (hidden characters escaped), a key
 * `__proto__` a key like any other; the cells missing from a short row are left out, like
 * the data formats tool does. Two spaces of indent, a line break at the end.
 * @throws CsvWorkshopError `output-too-large`.
 */
export function writeJson(
  table: CsvTable,
  rows?: Uint32Array,
  maxOutputBytes: number = CSV_WORKSHOP_LIMITS.maxOutputBytes,
): string {
  return writeJsonParts(table, rows, maxOutputBytes).toString();
}

/** `writeJson`, kept in parts for a file written as bytes. */
export function writeJsonParts(
  table: CsvTable,
  rows?: Uint32Array,
  maxOutputBytes: number = CSV_WORKSHOP_LIMITS.maxOutputBytes,
): Output {
  const keys = table.names.map((name) => encodeJsonString(name));
  const out = new Output(maxOutputBytes);
  const total = rows?.length ?? table.rowCount;
  if (total === 0) {
    out.push('[]\n');
    return out;
  }
  out.push('[\n');
  for (let at = 0; at < total; at += 1) {
    const row = rowAt(rows, at);
    const count = Math.min(table.cellsIn(row), keys.length);
    const members: string[] = [];
    for (let column = 0; column < count; column += 1) {
      members.push(`    ${keys[column] ?? '""'}: ${encodeJsonString(table.cell(row, column))}`);
    }
    // A row has at least one cell: an empty line is one empty cell.
    const body = `  {\n${members.join(',\n')}\n  }`;
    out.push(body + (at < total - 1 ? ',\n' : '\n'));
  }
  out.push(']\n');
  return out;
}
