import { describe, expect, it } from 'vitest';

import { CsvWorkshopError, Deadline } from '../CsvWorkshopError';
import { CSV_WORKSHOP_LIMITS } from '../CsvWorkshopLimits';
import { scanCsv } from '../read/TolerantCsvScanner';
import { CsvTable } from '../table/CsvTable';
import { hasEdgeSpace, isBlank, profileColumn } from './ColumnProfiler';
import { histogramOf, quantile } from './HistogramBinner';

function column(values: readonly string[], naAsEmpty = false) {
  const text = ['x', ...values.map((value) => `"${value.replaceAll('"', '""')}"`)].join('\n');
  const table = new CsvTable(scanCsv(text, { delimiter: ',' }), true);
  return profileColumn(table, 0, { naAsEmpty });
}

describe('profileColumn, decimals', () => {
  it('keeps the most decimals written, none for integers, at most 6', () => {
    expect(column(['1', '2', '30']).profile.numbers?.decimals).toBe(0);
    expect(column(['1.5', '2.125', '3']).profile.numbers?.decimals).toBe(3);
    expect(column(['1,123456789', '2,5']).profile.numbers?.decimals).toBe(6);
  });
});

describe('profileColumn', () => {
  it('types a column of French numbers, one value out of the type counted apart', () => {
    const values = [
      ...Array.from({ length: 30 }, (_, index) => `${String(index + 1)},50`),
      'à voir',
    ];
    const { profile, index } = column(values);
    expect(profile.type).toBe('number');
    expect(profile.family).toBe('number-comma');
    expect(profile.outOfType).toBe(1);
    expect(profile.outOfTypeExamples).toEqual([{ value: 'à voir', row: 30 }]);
    expect(profile.numbers?.min).toBe(1.5);
    expect(profile.numbers?.max).toBe(30.5);
    expect(profile.numbers?.sum).toBeCloseTo(480);
    expect(profile.numbers?.median).toBe(16);
    expect(profile.numbers?.decimals).toBe(2);
    expect(index.isTyped(30)).toBe(false);
    expect(index.isTyped(0)).toBe(true);
    expect(index.numberAt(1)).toBe(2.5);
    expect(index.numberAt(30)).toBeNaN();
  });

  it('falls back to text under 95 % of the values of a type (question 24)', () => {
    const values = [...Array.from({ length: 18 }, (_, index) => String(index)), 'a', 'b'];
    const { profile, index } = column(values);
    expect(profile.type).toBe('text');
    expect(profile.outOfType).toBe(0);
    expect(profile.typed).toBe(20);
    expect(profile.lengths).toEqual({ min: 1, max: 2 });
    expect(profile.numbers).toBeUndefined();
    expect(index.isTyped(0)).toBe(true);
    expect(index.numberAt(0)).toBeNaN();
  });

  it('marks a French date out of the type of a column of ISO dates', () => {
    const values = [
      ...Array.from({ length: 25 }, (_, day) => `2026-03-${String(day + 1).padStart(2, '0')}`),
      '15/03/2026',
    ];
    const { profile } = column(values);
    expect(profile.type).toBe('date');
    expect(profile.family).toBe('date-iso');
    expect(profile.outOfType).toBe(1);
    expect(profile.dates).toEqual({ min: Date.UTC(2026, 2, 1), max: Date.UTC(2026, 2, 25) });
    expect(profile.histogram?.width).toBe(86_400_000 * 5);
  });

  it('counts empty cells, NA when asked, and spaces at the edges', () => {
    const values = ['a', '', '  ', 'NA', ' a', 'n/a'];
    expect(column(values).profile.empty).toBe(2);
    const { profile } = column(values, true);
    expect(profile.empty).toBe(4);
    expect(profile.edgeSpaces).toBe(2);
    expect(profile.top).toEqual([
      { value: 'a', count: 1 },
      { value: ' a', count: 1 },
    ]);
  });

  it('gives the most frequent values in order, first seen first on a tie', () => {
    const { profile } = column(['Lyon', 'Nantes', 'Nantes', 'Lille', 'Lyon', 'Nantes']);
    expect(profile.top).toEqual([
      { value: 'Nantes', count: 3 },
      { value: 'Lyon', count: 2 },
      { value: 'Lille', count: 1 },
    ]);
    expect(profile.distinct).toBe(3);
    expect(profile.distinctCapped).toBe(false);
  });

  it('counts __proto__ as a value like any other', () => {
    const { profile } = column(['__proto__', '__proto__', 'constructor']);
    expect(profile.top[0]).toEqual({ value: '__proto__', count: 2 });
    expect(({} as Record<string, unknown>)['count']).toBeUndefined();
  });

  it('stops counting distinct values at the limit', () => {
    const text = ['x', ...Array.from({ length: 12 }, (_, index) => `v${String(index % 6)}`)].join(
      '\n',
    );
    const table = new CsvTable(scanCsv(text, { delimiter: ',' }), true);
    const { profile } = profileColumn(table, 0, {
      naAsEmpty: false,
      limits: { ...CSV_WORKSHOP_LIMITS, maxDistinct: 4 },
    });
    expect(profile.distinct).toBe(4);
    expect(profile.distinctCapped).toBe(true);
  });

  it('gives an empty column the text type without statistics', () => {
    const { profile } = column(['', '']);
    expect(profile.type).toBe('text');
    expect(profile.lengths).toBeUndefined();
    expect(profile.filled).toBe(0);
  });

  it('stops by itself past its time', () => {
    const table = new CsvTable(scanCsv('x\n1\n2\n', { delimiter: ',' }), true);
    let now = 0;
    const deadline = new Deadline(5, () => (now += 10));
    expect(() => profileColumn(table, 0, { naAsEmpty: false, deadline })).toThrow(CsvWorkshopError);
  });
});

describe('cells', () => {
  it('tells spaces at the edges', () => {
    expect(hasEdgeSpace(' a')).toBe(true);
    expect(hasEdgeSpace('a\t')).toBe(true);
    expect(hasEdgeSpace('a\u00a0')).toBe(true);
    expect(hasEdgeSpace('a b')).toBe(false);
    expect(hasEdgeSpace('')).toBe(false);
  });

  it('tells empty cells', () => {
    expect(isBlank(' ', false)).toBe(true);
    expect(isBlank('N/A', false)).toBe(false);
    expect(isBlank('N/A', true)).toBe(true);
    expect(isBlank('-', true)).toBe(true);
  });
});

describe('histogramOf', () => {
  const sorted = (values: readonly number[]): Float64Array => Float64Array.from(values).sort();

  it('keeps whole classes for integers', () => {
    const histogram = histogramOf(sorted([1, 2, 2, 3, 3, 3, 4, 4, 5, 6]), true);
    expect(histogram?.width).toBe(1);
    expect(histogram?.counts).toEqual([1, 2, 3, 2, 1, 1]);
  });

  it('rounds the width to a nice step, 5 to 50 classes', () => {
    const values = Array.from({ length: 1000 }, (_, index) => (index * 7.3) % 1000);
    const histogram = histogramOf(sorted(values), false);
    expect(histogram).toBeDefined();
    const width = histogram?.width ?? 0;
    expect(
      [1, 2, 2.5, 5].some(
        (nice) => Math.abs(width / 10 ** Math.floor(Math.log10(width)) - nice) < 1e-9,
      ),
    ).toBe(true);
    expect(histogram?.counts.length).toBeGreaterThanOrEqual(5);
    expect(histogram?.counts.length).toBeLessThanOrEqual(50);
    expect(histogram?.counts.reduce((a, b) => a + b, 0)).toBe(1000);
  });

  it('caps the classes at 50 for a wide spread', () => {
    const values = [...Array.from({ length: 200 }, (_, index) => index / 100), 1_000_000];
    expect(histogramOf(sorted(values), false)?.counts.length).toBeLessThanOrEqual(50);
  });

  it('uses Sturges when the quartiles are equal', () => {
    const values = [...Array.from({ length: 20 }, () => 5), 0, 100];
    const histogram = histogramOf(sorted(values), true);
    expect(histogram?.counts.reduce((a, b) => a + b, 0)).toBe(22);
  });

  it('gives one class to a single value, nothing to no value', () => {
    expect(histogramOf(sorted([3, 3]), true)).toEqual({ start: 3, width: 1, counts: [2] });
    expect(histogramOf(new Float64Array(), true)).toBeUndefined();
  });

  it('does not split integers spread over a few units', () => {
    const histogram = histogramOf(sorted([0, 1, 1, 2]), true);
    expect(histogram?.width).toBe(1);
  });

  it('interpolates the quantiles', () => {
    expect(quantile(sorted([1, 2, 3, 4]), 0.5)).toBe(2.5);
  });
});

describe('histogramOf, edges', () => {
  const sorted = (values: readonly number[]): Float64Array => Float64Array.from(values).sort();

  it('widens integer classes past 50', () => {
    const values = Array.from({ length: 400 }, (_, index) => index * 37);
    const histogram = histogramOf(sorted(values), true);
    expect(histogram?.counts.length).toBeLessThanOrEqual(50);
    expect(Number.isInteger(histogram?.width)).toBe(true);
  });

  it('narrows decimal classes to reach 5', () => {
    const histogram = histogramOf(sorted([0, 0.1, 0.1, 0.1, 0.1, 0.1, 0.2, 0.9, 1]), false);
    expect(histogram?.counts.length).toBeGreaterThanOrEqual(5);
  });

  it('keeps 1 as the smallest class of integers', () => {
    expect(histogramOf(sorted([1, 1, 1, 1, 2, 2, 2]), true)?.width).toBe(1);
  });
});
