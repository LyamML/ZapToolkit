import { describe, expect, it } from 'vitest';

import { scanCsv } from '../read/TolerantCsvScanner';
import { CsvTable } from './CsvTable';

function table(text: string, header = true): CsvTable {
  return new CsvTable(scanCsv(text, { delimiter: ',' }), header);
}

describe('CsvTable', () => {
  it('names the columns from the header and keeps the rows apart from it', () => {
    const csv = table('nom,ville\nAda,Nantes\nLin,Lyon\n');
    expect(csv.names).toEqual(['nom', 'ville']);
    expect(csv.rowCount).toBe(2);
    expect(csv.cell(1, 1)).toBe('Lyon');
    expect(csv.line(0)).toBe(2);
    expect(csv.recordOf(0)).toBe(1);
    expect(csv.rowOf(0)).toBe(-1);
  });

  it('renames empty and repeated headers, and says so', () => {
    const csv = table('ville,,ville,ville_2\n1,2,3,4\n');
    expect(csv.names).toEqual(['ville', 'column2', 'ville_3', 'ville_2']);
    expect(csv.renamed).toEqual([
      { column: 1, original: '', name: 'column2' },
      { column: 2, original: 'ville', name: 'ville_3' },
    ]);
  });

  it('gives an empty header a suffix when its default name is taken', () => {
    expect(table('column2,\n1,2\n').names).toEqual(['column2', 'column2_2']);
  });

  it('names columns column1… without a header, as wide as the widest row', () => {
    const csv = table('a\nb,c,d\n', false);
    expect(csv.names).toEqual(['column1', 'column2', 'column3']);
    expect(csv.rowCount).toBe(2);
    expect(csv.cell(0, 2)).toBe('');
    expect(csv.cellsIn(0)).toBe(1);
    expect(csv.rawHeader()).toBe('');
    expect(csv.headerCells()).toEqual([]);
  });

  it('keeps each record whole, line break included', () => {
    const csv = table('a,b\r\n1,"x\ny"\r\n2,3');
    expect(csv.rawHeader()).toBe('a,b\r\n');
    expect(csv.rawRow(0)).toBe('1,"x\ny"\r\n');
    expect(csv.rawRow(1)).toBe('2,3');
    expect(csv.rowValues(0)).toEqual(['1', 'x\ny']);
    expect(csv.delimiter).toBe(',');
    expect(csv.text).toBe('a,b\r\n1,"x\ny"\r\n2,3');
  });

  it('opens a header alone as a table without rows', () => {
    const csv = table('a,b\n');
    expect(csv.rowCount).toBe(0);
    expect(csv.names).toEqual(['a', 'b']);
  });
});
