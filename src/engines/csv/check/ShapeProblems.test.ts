import { describe, expect, it } from 'vitest';

import { CsvWorkshopError, Deadline } from '../CsvWorkshopError';
import { profileColumn } from '../profile/ColumnProfiler';
import { scanCsv } from '../read/TolerantCsvScanner';
import { CsvTable } from '../table/CsvTable';
import { findDuplicateRows } from './DuplicateRows';
import { findShapeProblems, type ShapeProblem } from './ShapeProblems';

function problems(text: string, header = true): ShapeProblem[] {
  const scan = scanCsv(text, { delimiter: ',' });
  const table = new CsvTable(scan, header);
  const profiles = table.names.map(
    (_, column) => profileColumn(table, column, { naAsEmpty: false }).profile,
  );
  return findShapeProblems(scan, table, profiles);
}

const byKind = (list: readonly ShapeProblem[], kind: string): ShapeProblem | undefined =>
  list.find((problem) => problem.kind === kind);

describe('findShapeProblems', () => {
  it('finds nothing in a clean file', () => {
    expect(problems('a,b\n1,2\n3,4\n')).toEqual([]);
  });

  it('finds short and long rows with their line and the cells they have', () => {
    const found = problems('a,b,c\n1,2,3\n4,5\n6,7,8,9\n10,11\n');
    expect(byKind(found, 'short-row')).toMatchObject({
      severity: 'error',
      count: 2,
      rows: [1, 3],
      first: { row: 1, line: 3, column: 2 },
      cells: { found: 2, expected: 3 },
    });
    expect(byKind(found, 'long-row')).toMatchObject({ count: 1, rows: [2], first: { line: 4 } });
  });

  it('finds an unclosed quote and where the reading goes on', () => {
    const found = problems('a,b\n1,"2\n3,4\n');
    expect(byKind(found, 'unclosed-quote')).toMatchObject({
      count: 1,
      rows: [0],
      first: { row: 0, line: 2, column: 1 },
    });
  });

  it('finds text after a closing quote, even in the header', () => {
    const found = problems('"a"x,b\n"1"2,3\n');
    expect(byKind(found, 'text-after-quote')).toMatchObject({ count: 2, rows: [0] });
  });

  it('finds empty and repeated headers', () => {
    const found = problems('a,,a\n1,2,3\n');
    expect(byKind(found, 'empty-header')?.columns).toEqual([
      { column: 1, name: 'column2', original: '' },
    ]);
    expect(byKind(found, 'duplicate-header')?.columns).toEqual([
      { column: 2, name: 'a_2', original: 'a' },
    ]);
  });

  it('finds empty lines, apart from the short rows', () => {
    const found = problems('a,b\n1,2\n\n3,4\n');
    expect(byKind(found, 'empty-lines')).toMatchObject({
      severity: 'warning',
      count: 1,
      first: { line: 3 },
    });
    expect(byKind(found, 'short-row')).toBeUndefined();
  });

  it('counts spaces at the edges by column', () => {
    const found = problems('a,b\n" x",y\n1," z "\n" w",2\n');
    expect(byKind(found, 'edge-spaces')).toMatchObject({
      count: 3,
      rows: [0, 1, 2],
      first: { row: 0, column: 0 },
      columns: [
        { column: 0, name: 'a', count: 2 },
        { column: 1, name: 'b', count: 1 },
      ],
    });
  });

  it('finds bidirectional and zero-width characters, with their cell', () => {
    const found = problems('a,b\nx,y\u202ez\nw\u200b,v\n');
    expect(byKind(found, 'invisible')).toMatchObject({
      count: 2,
      rows: [0, 1],
      first: { row: 0, line: 2, column: 1 },
    });
  });

  it('places invisible characters of the header on line 1', () => {
    expect(byKind(problems('a\u200b,b\n1,2\n'), 'invisible')?.first).toEqual({
      row: -1,
      line: 1,
      column: 0,
    });
  });

  it('finds mixed line endings', () => {
    expect(byKind(problems('a\r\nb\nc\r\n', false), 'mixed-line-endings')).toMatchObject({
      count: 1,
      lineEndings: { crlf: 2, lf: 1, cr: 0 },
    });
  });

  it('lists errors before warnings', () => {
    const kinds = problems('a,b\n1\n\n" x",2\n').map((problem) => problem.severity);
    expect(kinds).toEqual(['error', 'warning', 'warning']);
  });
});

describe('findDuplicateRows', () => {
  function duplicates(text: string) {
    return findDuplicateRows(new CsvTable(scanCsv(text, { delimiter: ',' }), true));
  }

  it('finds the rows repeated cell for cell, the first of each group kept', () => {
    const found = duplicates('a,b\n1,x\n2,y\n1,x\n1,x\n2,y\n3,z\n');
    expect(found.repeats).toBe(3);
    expect([...found.groupOf]).toEqual([0, 1, 0, 0, 1, -1]);
  });

  it('tells apart rows whose cells only join the same way', () => {
    expect(duplicates('a,b\nab,c\na,bc\n').repeats).toBe(0);
  });

  it('leaves empty lines out', () => {
    expect(duplicates('a\n\n\nx\n').repeats).toBe(0);
  });

  it('tells apart rows of different lengths', () => {
    expect(duplicates('a,b\n1\n1,\n').repeats).toBe(0);
  });

  it('keeps apart rows of the same hash', () => {
    // Many rows: collisions in the table of slots are resolved by comparing the cells.
    const rows = Array.from({ length: 3000 }, (_, index) => String(index)).join('\n');
    expect(duplicates(`a\n${rows}\n${rows}\n`).repeats).toBe(3000);
  });

  it('stops by itself past its time', () => {
    let now = 0;
    const table = new CsvTable(scanCsv('a\n1\n', { delimiter: ',' }), true);
    expect(() => findDuplicateRows(table, new Deadline(1, () => (now += 5)))).toThrow(
      CsvWorkshopError,
    );
  });
});
