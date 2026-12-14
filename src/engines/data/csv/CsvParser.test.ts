import { DataError } from '../DataError';
import { DATA_LIMITS } from '../DataLimits';
import { parseCsv } from './CsvParser';
import { timeLimit } from '../../../test-timing';

function cells(text: string, delimiter = ','): (readonly string[])[] {
  return parseCsv(text, { delimiter }).map((record) => record.cells);
}

function failure(run: () => unknown): DataError {
  try {
    run();
  } catch (error) {
    if (error instanceof DataError) return error;
    throw error;
  }
  throw new Error('Expected a DataError');
}

describe('parseCsv', () => {
  it('reads fields and records (RFC 4180)', () => {
    expect(cells('a,b,c\n1,2,3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  it('reads quoted fields with delimiters, doubled quotes and line breaks', () => {
    expect(cells('"a,b","say ""hi""","line\nbreak"\nx,y,z')).toEqual([
      ['a,b', 'say "hi"', 'line\nbreak'],
      ['x', 'y', 'z'],
    ]);
  });

  it('accepts CRLF, LF and CR line breaks, and no break at the end', () => {
    expect(cells('a\r\nb\rc\n')).toEqual([['a'], ['b'], ['c']]);
  });

  it('keeps empty fields, empty lines and a trailing delimiter', () => {
    expect(cells('a,,c\n\nd,')).toEqual([['a', '', 'c'], [''], ['d', '']]);
  });

  it('reads any delimiter, tabs and semicolons included', () => {
    expect(cells('a;b\n"c;d";e', ';')).toEqual([
      ['a', 'b'],
      ['c;d', 'e'],
    ]);
    expect(cells('a\t"b\tc"', '\t')).toEqual([['a', 'b\tc']]);
  });

  it('keeps a quote inside an unquoted field as it is', () => {
    expect(cells('5" screen,x')).toEqual([['5" screen', 'x']]);
  });

  it('allows spaces after a closing quote', () => {
    expect(cells('"a"  ,b')).toEqual([['a', 'b']]);
  });

  it('gives the line where each record starts', () => {
    expect(parseCsv('a\n"b\nc"\nd', { delimiter: ',' }).map((record) => record.line)).toEqual([
      1, 2, 4,
    ]);
  });

  it('points at the opening quote of a quote never closed (E2)', () => {
    const error = failure(() => parseCsv('a,b\nc,"d\ne,f\n', { delimiter: ',' }));
    expect(error.code).toBe('invalid-source');
    expect(error.details).toEqual({
      reason: 'csv-unclosed-quote',
      position: { line: 2, column: 3 },
    });
  });

  it('refuses text after a closing quote, with its place', () => {
    const error = failure(() => parseCsv('x\n"a"b', { delimiter: ',' }));
    expect(error.details).toEqual({
      reason: 'csv-text-after-quote',
      position: { line: 2, column: 4 },
    });
  });

  it('stops quietly at an open quote at the end when reading a sample', () => {
    expect(
      parseCsv('a,b\n"c', { delimiter: ',', partial: true }).map((record) => record.cells),
    ).toEqual([['a', 'b']]);
  });

  it('stops after the records asked for', () => {
    expect(parseCsv('a\nb\nc', { delimiter: ',', maxRecords: 2 })).toHaveLength(2);
  });

  it('refuses a record longer than the line limit', () => {
    const limits = { ...DATA_LIMITS, maxLineLength: 10 };
    expect(
      failure(() => parseCsv('ok\n' + 'x'.repeat(11), { delimiter: ',', limits })).details,
    ).toEqual({ position: { line: 2, column: 1 }, limit: 10 });
    expect(failure(() => parseCsv(`"${'x'.repeat(20)}"`, { delimiter: ',', limits })).code).toBe(
      'line-too-long',
    );
  });

  it('refuses too many cells or columns (E5)', () => {
    const limits = { ...DATA_LIMITS, maxCells: 5, maxColumns: 3 };
    expect(failure(() => parseCsv('a,b,c,d', { delimiter: ',', limits })).code).toBe(
      'too-many-columns',
    );
    expect(failure(() => parseCsv('a,b\nc,d\ne,f', { delimiter: ',', limits })).code).toBe(
      'too-many-cells',
    );
  });

  it('reads a large file in one pass', () => {
    const text = 'id,name\n' + '1,"a, b"\n'.repeat(50_000);
    const start = performance.now();
    expect(parseCsv(text, { delimiter: ',' })).toHaveLength(50_001);
    expect(performance.now() - start).toBeLessThan(timeLimit(2_000));
  });
});
