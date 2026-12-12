import { Deadline } from '../CsvWorkshopError';
import type { TableCells } from '../table/CsvTable';

/** Rows that repeat an earlier row, cell for cell (spec § 2.1, « 3 doublons »). */
export interface DuplicateRows {
  /** For each row: the first row of its group, or -1 when the row is not repeated. */
  readonly groupOf: Int32Array;
  /** Rows that repeat an earlier one: what « Dédoublonner » would remove. */
  readonly repeats: number;
}

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/**
 * Finds the rows equal to another one over all columns, the extra cells of a long row
 * included. Rows with nothing but empty cells are left out (they are « lignes vides »).
 * An open-addressing table of row numbers and a 32-bit hash per row: a few bytes per row,
 * whatever the length of the cells; rows of the same hash are compared cell by cell.
 */
export function findDuplicateRows(
  table: TableCells,
  deadline: Deadline = Deadline.none(),
): DuplicateRows {
  const rows = table.rowCount;
  const groupOf = new Int32Array(rows).fill(-1);
  const hashes = new Uint32Array(rows);
  let size = 16;
  while (size < rows * 2) size *= 2;
  const slots = new Int32Array(size).fill(-1);
  let repeats = 0;
  for (let row = 0; row < rows; row += 1) {
    if (row % 4096 === 0) deadline.check();
    if (isEmptyRow(table, row)) continue;
    const hash = hashRow(table, row);
    hashes[row] = hash;
    let slot = hash & (size - 1);
    for (;;) {
      const other = slots[slot] ?? -1;
      if (other === -1) {
        slots[slot] = row;
        break;
      }
      if (hashes[other] === hash && sameRow(table, row, other)) {
        groupOf[other] = other;
        groupOf[row] = other;
        repeats += 1;
        break;
      }
      slot = (slot + 1) & (size - 1);
    }
  }
  return { groupOf, repeats };
}

function isEmptyRow(table: TableCells, row: number): boolean {
  const count = table.cellsIn(row);
  for (let column = 0; column < count; column += 1) {
    if (table.cell(row, column) !== '') return false;
  }
  return true;
}

function hashRow(table: TableCells, row: number): number {
  let hash = FNV_OFFSET;
  const count = table.cellsIn(row);
  for (let column = 0; column < count; column += 1) {
    const text = table.cell(row, column);
    for (let index = 0; index < text.length; index += 1) {
      hash = Math.imul(hash ^ text.charCodeAt(index), FNV_PRIME);
    }
    // A separator no text can make: `ab|c` and `a|bc` differ.
    hash = Math.imul(hash ^ 0x1_0000, FNV_PRIME);
  }
  return hash >>> 0;
}

function sameRow(table: TableCells, a: number, b: number): boolean {
  const count = table.cellsIn(a);
  if (count !== table.cellsIn(b)) return false;
  for (let column = 0; column < count; column += 1) {
    if (table.cell(a, column) !== table.cell(b, column)) return false;
  }
  return true;
}
