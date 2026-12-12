import type { CsvScan } from '../read/TolerantCsvScanner';

/** The cells of a table, by row and column; what the queries, the profile and the writers read. */
export interface TableCells {
  readonly rowCount: number;
  readonly columnCount: number;
  readonly names: readonly string[];
  /** The text of a cell, as read; `''` for a cell missing from a short row. */
  cell(row: number, column: number): string;
  /** The cells a row really has (fewer for a short row, more for a long one). */
  cellsIn(row: number): number;
  /** The line of the file the row starts on, from 1: the number shown in the grid. */
  line(row: number): number;
}

/** A column renamed because its header was empty or taken (spec § 2.4). */
export interface RenamedColumn {
  readonly column: number;
  /** The header as written in the file (`''` when empty). */
  readonly original: string;
  readonly name: string;
}

/**
 * A table read from a CSV (spec § 7, `CsvTable`): the scan of the source and the names of
 * its columns. A cell is read from the source when asked, so the table costs its positions
 * only. Records are kept whole, line break included, for a save « as received ».
 */
export class CsvTable implements TableCells {
  readonly rowCount: number;
  readonly columnCount: number;
  readonly names: readonly string[];
  /** Headers empty or taken, and the names given instead. */
  readonly renamed: readonly RenamedColumn[];
  private readonly first: number;

  constructor(
    private readonly scan: CsvScan,
    readonly hasHeader: boolean,
  ) {
    this.first = hasHeader && scan.recordCount > 0 ? 1 : 0;
    this.rowCount = scan.recordCount - this.first;
    if (this.first === 1) {
      const headers = this.recordValues(0);
      const named = uniqueNames(headers);
      this.names = named.names;
      this.renamed = named.renamed;
    } else {
      let width = 0;
      for (let record = 0; record < scan.recordCount; record += 1) {
        width = Math.max(width, this.cellsOf(record));
      }
      this.names = Array.from({ length: width }, (_, index) => columnName(index));
      this.renamed = [];
    }
    this.columnCount = this.names.length;
  }

  get delimiter(): string {
    return this.scan.delimiter;
  }

  get text(): string {
    return this.scan.text;
  }

  cell(row: number, column: number): string {
    return this.recordCell(row + this.first, column);
  }

  cellsIn(row: number): number {
    return this.cellsOf(row + this.first);
  }

  line(row: number): number {
    return this.scan.recordLine[row + this.first] ?? 0;
  }

  /** The record of a row, from 0, header included. */
  recordOf(row: number): number {
    return row + this.first;
  }

  /** The row of a record, or -1 for the header. */
  rowOf(record: number): number {
    return record - this.first;
  }

  /** The header as written in the file, line break included; empty without one. */
  rawHeader(): string {
    return this.first === 1 ? this.rawRecord(0) : '';
  }

  /** A row as written in the file, line break included (none for the last one, at times). */
  rawRow(row: number): string {
    return this.rawRecord(row + this.first);
  }

  /** The cells of the header record as read, for the writers. */
  headerCells(): readonly string[] {
    return this.first === 1 ? this.recordValues(0) : [];
  }

  /** Every cell a row has, extra ones included. */
  rowValues(row: number): string[] {
    return this.recordValues(row + this.first);
  }

  private rawRecord(record: number): string {
    return this.scan.text.slice(this.scan.recordStart[record], this.scan.recordStart[record + 1]);
  }

  private cellsOf(record: number): number {
    return (this.scan.recordCells[record + 1] ?? 0) - (this.scan.recordCells[record] ?? 0);
  }

  private recordCell(record: number, column: number): string {
    if (column >= this.cellsOf(record)) return '';
    const index = (this.scan.recordCells[record] ?? 0) + column;
    const value = this.scan.values.get(index);
    if (value !== undefined) return value;
    return this.scan.text.slice(this.scan.cellStart[index], this.scan.cellEnd[index]);
  }

  private recordValues(record: number): string[] {
    const count = this.cellsOf(record);
    const cells: string[] = [];
    for (let column = 0; column < count; column += 1) {
      cells.push(this.recordCell(record, column));
    }
    return cells;
  }
}

/** `column1`, `column2`…: the name of a column without a header, as in the data formats tool. */
export function columnName(index: number): string {
  return `column${String(index + 1)}`;
}

/** `a,a,` → `a`, `a_2`, `column3`: every column keeps a name of its own (spec § 2.4). */
function uniqueNames(headers: readonly string[]): {
  names: string[];
  renamed: RenamedColumn[];
} {
  const taken = new Set(headers);
  const used = new Set<string>();
  const renamed: RenamedColumn[] = [];
  const names = headers.map((header, column) => {
    let name = header === '' ? columnName(column) : header;
    if (used.has(name) || (header === '' && taken.has(name))) {
      const base = name;
      let suffix = 2;
      while (taken.has(`${base}_${String(suffix)}`) || used.has(`${base}_${String(suffix)}`)) {
        suffix += 1;
      }
      name = `${base}_${String(suffix)}`;
    }
    used.add(name);
    if (name !== header) renamed.push({ column, original: header, name });
    return name;
  });
  return { names, renamed };
}
