import { foldQuery, foldText } from '../../shared/TextFold';
import { CSV_WORKSHOP_LIMITS } from '../CsvWorkshopLimits';
import { Deadline } from '../CsvWorkshopError';
import { hasEdgeSpace, type ColumnIndex } from '../profile/ColumnProfiler';
import { comparableOf } from '../profile/ValueClassifier';
import type { TableCells } from '../table/CsvTable';

export type FilterOperator =
  | 'contains'
  | 'equals'
  | 'not-equals'
  | 'starts-with'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'empty'
  | 'not-empty'
  | 'out-of-type'
  | 'edge-spaces';

/** Operators that take no value. */
export const VALUELESS: ReadonlySet<FilterOperator> = new Set([
  'empty',
  'not-empty',
  'out-of-type',
  'edge-spaces',
]);

/** Operators that compare numbers or dates (spec § 2.3). */
export const ORDERED: ReadonlySet<FilterOperator> = new Set(['gt', 'gte', 'lt', 'lte']);

/** A filter on the cells of one column, or on a set of rows the reading found. */
export type TableFilter =
  | {
      readonly kind: 'column';
      readonly column: number;
      readonly operator: FilterOperator;
      readonly value: string;
      /** « Toutes sauf celles-ci » (A8). */
      readonly invert?: boolean;
    }
  | {
      readonly kind: 'rows';
      /** `duplicates`, or the kind of a problem of form. */
      readonly set: string;
      readonly invert?: boolean;
    };

export type SortDirection = 'asc' | 'desc';

export interface TableSort {
  readonly column: number;
  readonly direction: SortDirection;
}

/** What the grid shows: one sort at a time, filters combined with AND, a search. */
export interface ViewQuery {
  readonly sort?: TableSort | undefined;
  readonly filters: readonly TableFilter[];
  readonly search: string;
}

/** What a query reads besides the cells. */
export interface QuerySource {
  readonly table: TableCells;
  readonly indexes: readonly ColumnIndex[];
  /** Rows of a set (`duplicates`, a problem's rows): 1 when in it. */
  readonly rowSet: (name: string) => Uint8Array | undefined;
}

const GROUP_TYPED = 0;
const GROUP_OTHER = 1;
const GROUP_EMPTY = 2;

/**
 * Builds the rows of a view (spec § 2.3): their order (the sort, or the file's), then the
 * rows that pass every filter and the search. Only row numbers move; the cells never change.
 * The sort is kept for the next query, which most often changes a filter only.
 */
export class TableQuery {
  private sorted: { readonly key: string; readonly order: Uint32Array } | undefined;
  private readonly collator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
  /** Folded cells that are not plain ASCII, by value: a column repeats its values. */
  private readonly folded = new Map<string, string>();

  constructor(private readonly source: QuerySource) {}

  /**
   * @throws CsvWorkshopError `timeout` past the deadline (E5).
   */
  run(query: ViewQuery, deadline: Deadline = Deadline.none()): Uint32Array {
    const order = this.order(query.sort, deadline);
    const tests = [
      ...query.filters.map((filter) => this.test(filter)),
      ...(query.search.trim() === '' ? [] : [this.searchTest(query.search)]),
    ];
    if (tests.length === 0) return order;
    const kept = new Uint32Array(order.length);
    let size = 0;
    for (let at = 0; at < order.length; at += 1) {
      if (at % CSV_WORKSHOP_LIMITS.clockEvery === 0) deadline.check();
      const row = valueAt(order, at);
      if (tests.every((test) => test(row))) {
        kept[size] = row;
        size += 1;
      }
    }
    return kept.slice(0, size);
  }

  private order(sort: TableSort | undefined, deadline: Deadline): Uint32Array {
    const rows = this.source.table.rowCount;
    if (sort === undefined) return identity(rows);
    const key = `${String(sort.column)}:${sort.direction}`;
    if (this.sorted?.key !== key) {
      this.sorted = { key, order: this.sort(sort, deadline) };
    }
    return this.sorted.order;
  }

  /**
   * Stable, empty cells last in both directions; values of the type compared as numbers or
   * dates, the others as texts (French collation, numbers inside texts in their order).
   */
  private sort({ column, direction }: TableSort, deadline: Deadline): Uint32Array {
    const { table } = this.source;
    const index = this.source.indexes[column];
    const rows = table.rowCount;
    const groups = new Uint8Array(rows);
    const numbers = new Float64Array(rows);
    const texts = new Map<string, number>();
    const textOf = new Array<string | undefined>(rows);
    for (let row = 0; row < rows; row += 1) {
      if (row % CSV_WORKSHOP_LIMITS.clockEvery === 0) deadline.check();
      if (index?.isEmpty(row) ?? table.cell(row, column).trim() === '') {
        groups[row] = GROUP_EMPTY;
      } else if (index !== undefined && !Number.isNaN(index.numberAt(row))) {
        groups[row] = GROUP_TYPED;
        numbers[row] = index.numberAt(row);
      } else {
        groups[row] = GROUP_OTHER;
        const text = table.cell(row, column);
        textOf[row] = text;
        texts.set(text, 0);
      }
    }
    // Each distinct text is compared once: rows then compare ranks.
    const ranks = [...texts.keys()].sort((a, b) => this.collator.compare(a, b) || cmp(a, b));
    ranks.forEach((text, rank) => texts.set(text, rank));
    const rank = new Uint32Array(rows);
    for (let row = 0; row < rows; row += 1) {
      const text = textOf[row];
      const found = text === undefined ? undefined : texts.get(text);
      if (found !== undefined) rank[row] = found;
    }
    deadline.check();
    const sign = direction === 'asc' ? 1 : -1;
    const order = identity(rows);
    return order.sort((a, b) => {
      const group = valueAt(groups, a);
      if (group !== valueAt(groups, b)) return group - valueAt(groups, b);
      const keys = group === GROUP_TYPED ? numbers : rank;
      // Empty cells all have the key 0: they keep the file's order.
      return (valueAt(keys, a) - valueAt(keys, b)) * sign || a - b;
    });
  }

  private test(filter: TableFilter): (row: number) => boolean {
    const test = filter.kind === 'rows' ? this.setTest(filter.set) : this.columnTest(filter);
    return filter.invert === true ? (row) => !test(row) : test;
  }

  private setTest(name: string): (row: number) => boolean {
    const set = this.source.rowSet(name);
    return (row) => set?.[row] === 1;
  }

  private columnTest(filter: Extract<TableFilter, { kind: 'column' }>): (row: number) => boolean {
    const { table } = this.source;
    const { column, value } = filter;
    const index = this.source.indexes[column];
    const cell = (row: number): string => table.cell(row, column);
    const isEmpty = (row: number): boolean => index?.isEmpty(row) ?? cell(row).trim() === '';
    switch (filter.operator) {
      case 'empty':
        return isEmpty;
      case 'not-empty':
        return (row) => !isEmpty(row);
      case 'out-of-type':
        return (row) => !isEmpty(row) && index?.isTyped(row) === false;
      case 'edge-spaces':
        return (row) => hasEdgeSpace(cell(row));
      case 'equals':
        return (row) => cell(row) === value;
      case 'not-equals':
        return (row) => cell(row) !== value;
      case 'contains': {
        const needle = foldQuery(value);
        return (row) => this.fold(cell(row)).includes(needle);
      }
      case 'starts-with': {
        const needle = foldQuery(value);
        return (row) => this.fold(cell(row)).startsWith(needle);
      }
      default:
        return this.orderedTest(filter.operator, value, index);
    }
  }

  /**
   * `>`, `≥`, `<`, `≤` on the numbers of a column of numbers, the dates of a column of dates;
   * a value that does not read keeps nothing.
   */
  private orderedTest(
    operator: FilterOperator,
    value: string,
    index: ColumnIndex | undefined,
  ): (row: number) => boolean {
    const target = index === undefined ? undefined : comparableOf(value, index.type);
    if (target === undefined || index === undefined) return () => false;
    const compare: Readonly<Record<string, (a: number) => boolean>> = {
      gt: (a) => a > target,
      gte: (a) => a >= target,
      lt: (a) => a < target,
      lte: (a) => a <= target,
    };
    const pass = compare[operator] ?? (() => false);
    return (row) => pass(index.numberAt(row));
  }

  /** Every column, case and accents ignored (spec § 2.3). */
  private searchTest(search: string): (row: number) => boolean {
    const needle = foldQuery(search);
    const { table } = this.source;
    const columns = table.columnCount;
    return (row) => {
      for (let column = 0; column < columns; column += 1) {
        if (this.fold(table.cell(row, column)).includes(needle)) return true;
      }
      return false;
    };
  }

  /** A cell folded once for every search on this table, up to a bound on the values kept. */
  private fold(text: string): string {
    if (ASCII.test(text)) return text.toLowerCase();
    const known = this.folded.get(text);
    if (known !== undefined) return known;
    const folded = foldText(text);
    if (this.folded.size < FOLDED_KEPT) this.folded.set(text, folded);
    return folded;
  }
}

/** Distinct folded values kept by a table: enough for its repeated values, bounded memory. */
const FOLDED_KEPT = 200_000;

const ASCII = /^[\x20-\x7e]*$/;

/** A cell folded for a search: lower case, without accents; quick for plain ASCII. */
export function fold(text: string): string {
  return ASCII.test(text) ? text.toLowerCase() : foldText(text);
}

function identity(rows: number): Uint32Array {
  const order = new Uint32Array(rows);
  for (let row = 0; row < rows; row += 1) order[row] = row;
  return order;
}

/** Distinct texts the collation finds equal (`a`, `A`), in code order. */
function cmp(a: string, b: string): number {
  return a < b ? -1 : 1;
}

/** A number of a typed array, at an index known to be inside it. */
function valueAt(array: Uint8Array | Uint32Array | Float64Array, index: number): number {
  return array[index] ?? 0;
}
