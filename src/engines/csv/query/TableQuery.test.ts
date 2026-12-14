import { describe, expect, it } from 'vitest';

import { CsvWorkshopError, Deadline } from '../CsvWorkshopError';
import { CSV_WORKSHOP_LIMITS } from '../CsvWorkshopLimits';
import { profileColumn } from '../profile/ColumnProfiler';
import { scanCsv } from '../read/TolerantCsvScanner';
import { CsvTable } from '../table/CsvTable';
import { fold, TableQuery, type TableFilter, type ViewQuery } from './TableQuery';
import { timeLimit } from '../../../test-timing';

const CSV = [
  'n;ville;montant;date;note',
  '1;Nantes;1 234,50;2026-03-02;Élan',
  '2;Lyon;10 000,00;15/03/2026;b',
  '3;;99,90;2026-01-10;',
  '4; Nantes;à voir;2026-02-01;éclair',
  '5;Lille;2,00;;A10',
  '6;Nantes;;2026-03-01;a9',
].join('\n');

function query(sets: Record<string, Uint8Array> = {}, text = CSV): TableQuery {
  const table = new CsvTable(scanCsv(text, { delimiter: ';' }), true);
  const indexes = table.names.map(
    // A small table: half the values of a type are enough to give it to the column.
    (_, column) =>
      profileColumn(table, column, {
        naAsEmpty: false,
        limits: { ...CSV_WORKSHOP_LIMITS, typeShare: 0.5 },
      }).index,
  );
  return new TableQuery({ table, indexes, rowSet: (name) => sets[name] });
}

function run(view: Partial<ViewQuery>, target = query()): number[] {
  return [...target.run({ filters: [], search: '', ...view })];
}

function filter(column: number, operator: string, value = '', invert = false): TableFilter {
  return { kind: 'column', column, operator, value, invert } as TableFilter;
}

describe('TableQuery, sort', () => {
  it('sorts French numbers as numbers, values out of the type after them, empty last', () => {
    expect(run({ sort: { column: 2, direction: 'asc' } })).toEqual([4, 2, 0, 1, 3, 5]);
    expect(run({ sort: { column: 2, direction: 'desc' } })).toEqual([1, 0, 2, 4, 3, 5]);
  });

  it('sorts ISO and French dates together as dates', () => {
    expect(run({ sort: { column: 3, direction: 'asc' } })).toEqual([2, 3, 5, 0, 1, 4]);
  });

  it('sorts texts in French order, numbers inside in their order, accents ignored', () => {
    expect(run({ sort: { column: 4, direction: 'asc' } })).toEqual([5, 4, 1, 3, 0, 2]);
  });

  it('is stable: equal values keep the order of the file', () => {
    expect(run({ sort: { column: 1, direction: 'desc' } })).toEqual([0, 5, 1, 4, 3, 2]);
  });

  it('keeps the sort for the next query and sorts again when it changes', () => {
    const target = query();
    const first = target.run({ sort: { column: 0, direction: 'desc' }, filters: [], search: '' });
    const second = target.run({ sort: { column: 0, direction: 'desc' }, filters: [], search: '' });
    expect(second).toBe(first);
    expect(run({ sort: { column: 0, direction: 'asc' } }, target)).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('TableQuery, filters and search', () => {
  it('searches every cell, case and accents ignored', () => {
    expect(run({ search: 'NANTES' })).toEqual([0, 3, 5]);
    expect(run({ search: 'elan' })).toEqual([0]);
    expect(run({ search: '   ' })).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('keeps a value with its spaces apart in « equals » (a facet)', () => {
    expect(run({ filters: [filter(1, 'equals', 'Nantes')] })).toEqual([0, 5]);
    expect(run({ filters: [filter(1, 'not-equals', 'Nantes')] })).toEqual([1, 2, 3, 4]);
  });

  it('reads « contains » and « starts with » without case nor accents', () => {
    expect(run({ filters: [filter(4, 'contains', 'ECL')] })).toEqual([3]);
    expect(run({ filters: [filter(1, 'starts-with', 'l')] })).toEqual([1, 4]);
  });

  it('compares numbers and dates, the values out of the type left out', () => {
    expect(run({ filters: [filter(2, 'gt', '100')] })).toEqual([0, 1]);
    expect(run({ filters: [filter(2, 'gte', '99,9')] })).toEqual([0, 1, 2]);
    expect(run({ filters: [filter(2, 'lt', '3')] })).toEqual([4]);
    expect(run({ filters: [filter(3, 'lte', '01/03/2026')] })).toEqual([2, 3, 5]);
    expect(run({ filters: [filter(2, 'gt', 'abc')] })).toEqual([]);
    expect(run({ filters: [filter(1, 'gt', '3')] })).toEqual([]);
  });

  it('finds empty cells, filled ones, values out of the type and spaces at the edges', () => {
    expect(run({ filters: [filter(1, 'empty')] })).toEqual([2]);
    expect(run({ filters: [filter(2, 'not-empty')] })).toEqual([0, 1, 2, 3, 4]);
    expect(run({ filters: [filter(2, 'out-of-type')] })).toEqual([3]);
    expect(run({ filters: [filter(1, 'edge-spaces')] })).toEqual([3]);
  });

  it('combines filters with AND and turns one around (« Toutes sauf celles-ci »)', () => {
    expect(
      run({ filters: [filter(1, 'contains', 'nantes'), filter(2, 'empty', '', true)] }),
    ).toEqual([0, 3]);
  });

  it('filters by a set of rows found at the reading', () => {
    const sets = { duplicates: Uint8Array.from([0, 1, 0, 1, 0, 0]) };
    const target = query(sets);
    expect(run({ filters: [{ kind: 'rows', set: 'duplicates' }] }, target)).toEqual([1, 3]);
    expect(run({ filters: [{ kind: 'rows', set: 'duplicates', invert: true }] }, target)).toEqual([
      0, 2, 4, 5,
    ]);
    expect(run({ filters: [{ kind: 'rows', set: 'unknown' }] }, target)).toEqual([]);
  });

  it('filters the sorted order', () => {
    expect(run({ sort: { column: 0, direction: 'desc' }, search: 'nantes' })).toEqual([5, 3, 0]);
  });

  it('stops by itself past its time, so the view does not change (E5)', () => {
    let now = 0;
    const deadline = new Deadline(1, () => (now += 5));
    expect(() => query().run({ filters: [], search: 'x', sort: undefined }, deadline)).toThrow(
      CsvWorkshopError,
    );
  });

  it('works on a column without an index', () => {
    const table = new CsvTable(scanCsv('a\nx\n\n', { delimiter: ',' }), true);
    const bare = new TableQuery({ table, indexes: [], rowSet: () => undefined });
    expect([...bare.run({ filters: [filter(0, 'empty')], search: '' })]).toEqual([1]);
    expect([...bare.run({ filters: [filter(0, 'out-of-type')], search: '' })]).toEqual([]);
    expect([
      ...bare.run({ sort: { column: 0, direction: 'asc' }, filters: [], search: '' }),
    ]).toEqual([0, 1]);
    expect([...bare.run({ filters: [filter(0, 'gt', '1')], search: '' })]).toEqual([]);
  });
});

describe('fold', () => {
  it('folds plain ASCII quickly and the rest without accents', () => {
    expect(fold('ABC')).toBe('abc');
    expect(fold('Œuvre Éclair')).toBe('oeuvre eclair');
  });
});

describe('TableQuery, ties and size', () => {
  it('puts texts the collation finds equal in code order, the same each time', () => {
    const table = query({}, 'v\nb\na\nB\nA\na\n');
    expect(run({ sort: { column: 0, direction: 'asc' } }, table)).toEqual([3, 1, 4, 2, 0]);
    expect(run({ sort: { column: 0, direction: 'desc' } }, table)).toEqual([0, 2, 1, 4, 3]);
  });

  it('searches a large accented table well inside its time (spec § 3)', () => {
    const lines = ['nom;ville;note'];
    for (let row = 0; row < 120_000; row += 1) {
      lines.push(
        `Hélène Gérard ${String(row)};Besançon-sur-Mère;Élève très appliquée ${String(row)}`,
      );
    }
    const table = new CsvTable(scanCsv(lines.join('\n'), { delimiter: ';' }), true);
    const target = new TableQuery({ table, indexes: [], rowSet: () => undefined });
    const start = performance.now();
    expect(target.run({ filters: [], search: 'MERE ZZZ' }).length).toBe(0);
    const contains = target.run({
      filters: [filter(2, 'contains', 'APPLIQUEE 11999')],
      search: '',
    });
    expect(contains.length).toBe(11);
    expect(performance.now() - start).toBeLessThan(timeLimit(4_000));
  });
});
