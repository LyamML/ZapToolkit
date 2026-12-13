import { describe, expect, it } from 'vitest';

import { CsvWorkshopError } from '../CsvWorkshopError';
import { CsvTable } from '../table/CsvTable';
import { GrowableUint32 } from './GrowableUint32';
import { scanCsv } from './TolerantCsvScanner';

function rows(text: string, delimiter = ','): string[][] {
  const table = new CsvTable(scanCsv(text, { delimiter }), false);
  return Array.from({ length: table.rowCount }, (_, row) => table.rowValues(row));
}

describe('scanCsv', () => {
  it('reads plain and quoted cells, doubled quotes and line breaks inside quotes', () => {
    expect(rows('a,"b ""c""",d\r\n"x\ny",2\n')).toEqual([
      ['a', 'b "c"', 'd'],
      ['x\ny', '2'],
    ]);
  });

  it('reads any delimiter and every kind of line break', () => {
    expect(rows('a;b\rc;d\ne;f\r\ng;h', ';')).toEqual([
      ['a', 'b'],
      ['c', 'd'],
      ['e', 'f'],
      ['g', 'h'],
    ]);
  });

  it('counts the line breaks between records and keeps the line of each record', () => {
    const scan = scanCsv('a\r\n"b\nc"\nd\re', { delimiter: ',' });
    expect(scan.lineEndings).toEqual({ crlf: 1, lf: 1, cr: 1 });
    expect([...scan.recordLine]).toEqual([1, 2, 4, 5]);
  });

  it('keeps a quote inside an unquoted cell as it is', () => {
    expect(rows('5" screen,b')).toEqual([['5" screen', 'b']]);
  });

  it('reads a quote never closed as a plain character and goes on at the next line', () => {
    const scan = scanCsv('a,"bc\nd,e\n', { delimiter: ',' });
    const table = new CsvTable(scan, false);
    expect(table.rowValues(0)).toEqual(['a', '"bc']);
    expect(table.rowValues(1)).toEqual(['d', 'e']);
    expect(scan.faults).toEqual([{ kind: 'unclosed-quote', record: 0, cell: 1, line: 1 }]);
  });

  it('keeps the text after a closing quote in the cell, and notes it', () => {
    const scan = scanCsv('"ab" cd,"x""y"z\n', { delimiter: ',' });
    const table = new CsvTable(scan, false);
    expect(table.rowValues(0)).toEqual(['ab cd', 'x"yz']);
    expect(scan.faults.map((fault) => fault.kind)).toEqual([
      'text-after-quote',
      'text-after-quote',
    ]);
  });

  it('drops the spaces between a closing quote and the delimiter', () => {
    expect(rows('"a"  ,b')).toEqual([['a', 'b']]);
  });

  it('reads an empty line as a record of one empty cell', () => {
    expect(rows('a\n\nb\n')).toEqual([['a'], [''], ['b']]);
  });

  it('reads a quote that would close past the length of a line as never closed', () => {
    const text = `"a${'\nbb'.repeat(10)}"\n`;
    const scan = scanCsv(text, {
      delimiter: ',',
      limits: { maxCells: 100, maxColumns: 10, maxLineLength: 20 },
    });
    expect(scan.faults[0]?.kind).toBe('unclosed-quote');
  });

  it('stops at the limits of cells, columns and line length', () => {
    const limits = { maxCells: 4, maxColumns: 3, maxLineLength: 10 };
    const fail = (text: string): string => {
      try {
        scanCsv(text, { delimiter: ',', limits });
        return 'none';
      } catch (error) {
        return error instanceof CsvWorkshopError ? error.code : 'other';
      }
    };
    expect(fail('a,b\nc,d\ne')).toBe('too-many-cells');
    expect(fail('a,b,c,d')).toBe('too-many-columns');
    expect(fail('abcdefghijklmnop')).toBe('line-too-long');
  });

  it('tells its progress every few thousand records', () => {
    const calls: number[] = [];
    scanCsv('a\n'.repeat(70_000), {
      delimiter: ',',
      onProgress: (_read, records) => calls.push(records),
    });
    expect(calls).toEqual([32_768, 65_536]);
  });
});

describe('GrowableUint32', () => {
  it('grows past its first size and keeps every value', () => {
    const list = new GrowableUint32(1);
    for (let value = 0; value < 5; value += 1) list.push(value);
    expect(list.length).toBe(5);
    expect([...list.finish()]).toEqual([0, 1, 2, 3, 4]);
  });
});
