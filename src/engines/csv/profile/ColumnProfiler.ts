import { CSV_WORKSHOP_LIMITS, type CsvWorkshopLimits } from '../CsvWorkshopLimits';
import { Deadline } from '../CsvWorkshopError';
import type { TableCells } from '../table/CsvTable';
import { histogramOf, quantile, type Histogram } from './HistogramBinner';
import {
  COLUMN_FAMILIES,
  classifyValue,
  inFamily,
  typeOfFamily,
  type ColumnFamily,
  type ColumnType,
  type ValueClass,
} from './ValueClassifier';

/** The values read as empty with « Traiter aussi comme vides » (spec A2), case ignored. */
const NA_TOKENS = new Set(['na', 'n/a', 'null', '-']);

/** Whether a cell counts as empty: nothing but spaces, or `NA`… when asked. */
export function isBlank(text: string, naAsEmpty: boolean): boolean {
  const trimmed = text.trim();
  return trimmed === '' || (naAsEmpty && NA_TOKENS.has(trimmed.toLowerCase()));
}

/** Whether a cell starts or ends with a space or a tab (spec § 2.4, « espaces au bord »). */
export function hasEdgeSpace(text: string): boolean {
  if (text === '') return false;
  return isEdge(text.charCodeAt(0)) || isEdge(text.charCodeAt(text.length - 1));
}

function isEdge(code: number): boolean {
  return code === 0x20 || code === 0x09 || code === 0xa0 || code === 0x202f;
}

const CLASSES: readonly ValueClass[] = [
  'empty',
  'integer',
  'decimal',
  'decimal-comma',
  'boolean',
  'date-iso',
  'date-fr',
  'email',
  'url',
  'text',
];
const NUMBER_CLASSES: ReadonlySet<ValueClass> = new Set(['integer', 'decimal', 'decimal-comma']);
const CLASS_CODE = new Map(CLASSES.map((kind, code) => [kind, code]));

/** The class of a cell from its code. */
function classAt(classes: Uint8Array, row: number): ValueClass {
  return CLASSES[classes[row] ?? 0] ?? 'empty';
}

/** How often a value comes up in a column. */
export interface ValueCount {
  readonly value: string;
  readonly count: number;
}

export interface ColumnProfile {
  readonly column: number;
  readonly name: string;
  readonly type: ColumnType;
  /** The form of the type: dot or comma decimals, ISO or French dates. */
  readonly family: ColumnFamily | undefined;
  /** Cells not empty. */
  readonly filled: number;
  readonly empty: number;
  /** Values of the type. */
  readonly typed: number;
  readonly outOfType: number;
  /** A few values out of the type, with their row. */
  readonly outOfTypeExamples: readonly { readonly value: string; readonly row: number }[];
  readonly distinct: number;
  /** More distinct values than the limit: `distinct` is the limit. */
  readonly distinctCapped: boolean;
  readonly edgeSpaces: number;
  readonly top: readonly ValueCount[];
  readonly numbers?: {
    readonly min: number;
    readonly max: number;
    readonly mean: number;
    readonly median: number;
    readonly sum: number;
    /** The most decimals a value of the column is written with (at most 6): `12,00` → 2. */
    readonly decimals: number;
  };
  readonly dates?: { readonly min: number; readonly max: number };
  readonly lengths?: { readonly min: number; readonly max: number };
  readonly histogram?: Histogram;
}

/**
 * The classes of a column's cells, kept for the sorts and the filters: one byte per cell,
 * and the number or time of the values of the type.
 */
export class ColumnIndex {
  constructor(
    readonly type: ColumnType,
    readonly family: ColumnFamily | undefined,
    private readonly classes: Uint8Array,
    private readonly numbers: Float64Array | undefined,
  ) {}

  isEmpty(row: number): boolean {
    return this.classes[row] === 0;
  }

  /** A value of the column's type. */
  isTyped(row: number): boolean {
    if (this.family === undefined) return !this.isEmpty(row);
    return inFamily(classAt(this.classes, row), this.family);
  }

  /**
   * The number or time a sort or a filter compares: any number in a column of numbers, any
   * date in a column of dates (a French date in a column of ISO dates is out of the type,
   * but still a date); NaN for any other cell.
   */
  numberAt(row: number): number {
    const kind = classAt(this.classes, row);
    const same =
      (this.type === 'number' && NUMBER_CLASSES.has(kind)) ||
      (this.type === 'date' && (kind === 'date-iso' || kind === 'date-fr'));
    return same ? (this.numbers?.[row] ?? Number.NaN) : Number.NaN;
  }
}

const DAY = 86_400_000;

/**
 * Profiles a column (spec § 2.5): type chosen among the families when it covers at least
 * 95 % of the values, the others counted « hors type » with examples; statistics on the
 * values of the type only, never by comparing texts; distinct values counted exactly up to
 * a limit; counts in a `Map` (a value `__proto__` is a value like any other).
 */
export function profileColumn(
  table: TableCells,
  column: number,
  options: {
    readonly naAsEmpty: boolean;
    readonly limits?: CsvWorkshopLimits;
    readonly deadline?: Deadline;
  },
): { readonly profile: ColumnProfile; readonly index: ColumnIndex } {
  const limits = options.limits ?? CSV_WORKSHOP_LIMITS;
  const deadline = options.deadline ?? Deadline.none();
  const rows = table.rowCount;
  const classes = new Uint8Array(rows);
  const values = new Float64Array(rows).fill(Number.NaN);
  const counts = new Map<string, number>();
  const familyCounts = new Map<ColumnFamily, number>();
  let capped = false;
  let empty = 0;
  let edgeSpaces = 0;
  let lengthMin = Number.POSITIVE_INFINITY;
  let lengthMax = 0;
  let decimals = 0;
  for (let row = 0; row < rows; row += 1) {
    if (row % limits.clockEvery === 0) deadline.check();
    const text = table.cell(row, column);
    if (hasEdgeSpace(text)) edgeSpaces += 1;
    if (isBlank(text, options.naAsEmpty)) {
      empty += 1;
      continue;
    }
    const classified = classifyValue(text);
    classes[row] = CLASS_CODE.get(classified.kind) ?? 0;
    if (classified.value !== undefined) values[row] = classified.value;
    if (classified.kind === 'decimal' || classified.kind === 'decimal-comma') {
      decimals = Math.max(decimals, decimalsOf(text));
    }
    for (const family of COLUMN_FAMILIES) {
      if (inFamily(classified.kind, family)) {
        familyCounts.set(family, (familyCounts.get(family) ?? 0) + 1);
      }
    }
    lengthMin = Math.min(lengthMin, text.length);
    lengthMax = Math.max(lengthMax, text.length);
    const seen = counts.get(text);
    if (seen !== undefined) counts.set(text, seen + 1);
    else if (counts.size < limits.maxDistinct) counts.set(text, 1);
    else capped = true;
  }
  const filled = rows - empty;
  const family = chooseFamily(familyCounts, filled, limits.typeShare);
  const type = typeOfFamily(family);
  const typedValues: number[] = [];
  const examples: { value: string; row: number }[] = [];
  let outOfType = 0;
  for (let row = 0; row < rows && family !== undefined; row += 1) {
    const kind = classAt(classes, row);
    if (kind === 'empty') continue;
    if (inFamily(kind, family)) {
      typedValues.push(values[row] ?? 0);
      continue;
    }
    outOfType += 1;
    if (examples.length < limits.outOfTypeExamples) {
      examples.push({ value: table.cell(row, column), row });
    }
  }
  const index = new ColumnIndex(type, family, classes, family === undefined ? undefined : values);
  const profile: ColumnProfile = {
    column,
    name: table.names[column] ?? '',
    type,
    family,
    filled,
    empty,
    typed: family === undefined ? filled : typedValues.length,
    outOfType,
    outOfTypeExamples: examples,
    distinct: counts.size,
    distinctCapped: capped,
    edgeSpaces,
    top: topValues(counts, limits.topValues),
    ...statistics(type, typedValues, family === 'date-iso' || family === 'date-fr', decimals),
    ...(type === 'text' && filled > 0 ? { lengths: { min: lengthMin, max: lengthMax } } : {}),
  };
  return { profile, index };
}

function chooseFamily(
  counts: ReadonlyMap<ColumnFamily, number>,
  filled: number,
  share: number,
): ColumnFamily | undefined {
  let best: ColumnFamily | undefined;
  let bestCount = 0;
  for (const family of COLUMN_FAMILIES) {
    const count = counts.get(family) ?? 0;
    if (count > bestCount) {
      best = family;
      bestCount = count;
    }
  }
  return best !== undefined && bestCount >= filled * share ? best : undefined;
}

function topValues(counts: ReadonlyMap<string, number>, size: number): ValueCount[] {
  // Map order is the order of first appearance: equal counts keep it (stable sort).
  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, size);
}

/** The decimals kept for the statistics of a column: beyond, the figures mean little. */
const MAX_DECIMALS = 6;

/** Digits after the decimal mark of a number as written, at most 6. */
function decimalsOf(text: string): number {
  const trimmed = text.trimEnd();
  const mark = Math.max(trimmed.lastIndexOf(','), trimmed.lastIndexOf('.'));
  return Math.min(MAX_DECIMALS, trimmed.length - mark - 1);
}

function statistics(
  type: ColumnType,
  typed: readonly number[],
  dates: boolean,
  decimals: number,
): Partial<Pick<ColumnProfile, 'numbers' | 'dates' | 'histogram'>> {
  if (typed.length === 0 || (type !== 'number' && type !== 'date')) return {};
  const sorted = Float64Array.from(typed).sort();
  const min = sorted[0] ?? 0;
  const max = sorted[sorted.length - 1] ?? 0;
  if (dates) {
    const days = sorted.map((time) => Math.floor(time / DAY));
    const histogram = histogramOf(days, true);
    return {
      dates: { min, max },
      ...(histogram === undefined
        ? {}
        : {
            histogram: {
              start: histogram.start * DAY,
              width: histogram.width * DAY,
              counts: histogram.counts,
            },
          }),
    };
  }
  let sum = 0;
  for (const value of sorted) sum += value;
  const integers = sorted.every((value) => Number.isInteger(value));
  const histogram = histogramOf(sorted, integers);
  return {
    numbers: {
      min,
      max,
      mean: sum / sorted.length,
      median: quantile(sorted, 0.5),
      sum,
      decimals,
    },
    ...(histogram === undefined ? {} : { histogram }),
  };
}
