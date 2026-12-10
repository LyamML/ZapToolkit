import { JsonError } from '../../json/JsonError';
import { unflattenJson } from '../../json/JsonFlattener';
import type { JsonMember } from '../../json/JsonNode';
import { DataError } from '../DataError';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import type { DelimitedReadOptions } from '../DataOptions';
import { isValidDelimiter } from '../DataOptions';
import type { FormatReader, ReadResult } from '../FormatReader';
import { LossLog } from '../model/Loss';
import {
  arrayValue,
  member,
  nullValue,
  objectValue,
  stringValue,
  type ValueNode,
} from '../model/ValueTree';
import { parseCsv, type CsvRecord } from './CsvParser';
import { detectDelimiter } from './DelimiterDetector';
import { guessValue } from './TypeGuesser';

const BOM = '\u{feff}';

/**
 * Reads a delimited text (CSV, TSV, any delimiter) into rows (spec § 2.3): objects keyed by
 * the header (or `column1`, `column2`…), or arrays of cells. A short row leaves its missing
 * keys out, a long row drops its extra cells; both are reported, never hidden.
 */
export class CsvReader implements FormatReader<DelimitedReadOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  read(source: string, options: DelimitedReadOptions): ReadResult {
    const text = source.startsWith(BOM) ? source.slice(1) : source;
    const detected = options.delimiter === 'auto' || !isValidDelimiter(options.delimiter);
    const delimiter = detected ? detectDelimiter(text).delimiter : options.delimiter;
    const records = parseCsv(text, { delimiter, limits: this.limits })
      .map((record) =>
        options.trim ? { ...record, cells: record.cells.map((cell) => cell.trim()) } : record,
      )
      .filter((record) => !options.skipEmptyLines || !isEmptyLine(record));
    const losses = new LossLog();
    const cell = (text: string): ValueNode | undefined => this.cell(text, options, losses);
    const result =
      options.shape === 'arrays'
        ? this.arrays(records, cell)
        : this.objects(records, options, cell, losses);
    return {
      tree: result.tree,
      losses: losses.list(),
      stats: {
        rows: result.rows,
        columns: result.columns,
        delimiter,
        delimiterDetected: detected,
      },
    };
  }

  private cell(
    text: string,
    options: DelimitedReadOptions,
    losses: LossLog,
  ): ValueNode | undefined {
    if (text === '') {
      if (options.emptyCells === 'omit') return undefined;
      return options.emptyCells === 'null' ? nullValue() : stringValue('');
    }
    if (!options.guessTypes) return stringValue(text);
    const { value, type } = guessValue(text);
    if (type !== undefined) losses.add('type-guessed', { breakdown: type });
    return value;
  }

  private arrays(
    records: readonly CsvRecord[],
    cell: (text: string) => ValueNode | undefined,
  ): { tree: ValueNode; rows: number; columns: number } {
    const rows = records.map((record) =>
      arrayValue(record.cells.map((text) => cell(text) ?? nullValue())),
    );
    const columns = records.reduce((widest, record) => Math.max(widest, record.cells.length), 0);
    return { tree: arrayValue(rows), rows: rows.length, columns };
  }

  private objects(
    records: readonly CsvRecord[],
    options: DelimitedReadOptions,
    cell: (text: string) => ValueNode | undefined,
    losses: LossLog,
  ): { tree: ValueNode; rows: number; columns: number } {
    const [first, ...rest] = records;
    if (first === undefined) return { tree: arrayValue([]), rows: 0, columns: 0 };
    const header = options.header
      ? uniqueNames(first.cells, losses)
      : first.cells.map((_, index) => `column${String(index + 1)}`);
    const data = options.header ? rest : records;
    const rows = data.map((record) => {
      if (record.cells.length !== header.length) {
        losses.add('ragged-row', { where: String(record.line) });
      }
      const entries: JsonMember[] = [];
      header.forEach((key, index) => {
        const text = record.cells[index];
        const value = text === undefined ? undefined : cell(text);
        if (value !== undefined) entries.push(member(key, value));
      });
      const row = objectValue(entries);
      return options.nestHeaders ? this.nest(row) : row;
    });
    return { tree: arrayValue(rows), rows: rows.length, columns: header.length };
  }

  /** `a.b` headers to nested objects, with the rules of the JSON workshop (spec § 6.1). */
  private nest(row: ValueNode): ValueNode {
    if (row.kind === 'object') {
      for (const entry of row.entries) {
        if (entry.key.split('.').length > this.limits.maxDepth) {
          throw new DataError('too-deep', { limit: this.limits.maxDepth });
        }
      }
    }
    try {
      return unflattenJson(row, '.', () => 1);
    } catch (error) {
      if (error instanceof JsonError && error.code === 'forbidden-key') {
        throw new DataError('forbidden-key', { key: error.details.key ?? '' });
      }
      if (error instanceof JsonError && error.code === 'flat-conflict') {
        throw new DataError('header-conflict', { key: error.details.key ?? '' });
      }
      throw error;
    }
  }
}

function isEmptyLine(record: CsvRecord): boolean {
  return record.cells.length === 1 && record.cells[0] === '';
}

/** `a,a` → `a`, `a_2` (spec A8): every column keeps a name of its own. */
function uniqueNames(cells: readonly string[], losses: LossLog): string[] {
  const taken = new Set(cells);
  const used = new Set<string>();
  return cells.map((name) => {
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
    let suffix = 2;
    while (taken.has(`${name}_${String(suffix)}`) || used.has(`${name}_${String(suffix)}`)) {
      suffix += 1;
    }
    const renamed = `${name}_${String(suffix)}`;
    used.add(renamed);
    losses.add('duplicate-key', { item: name, where: renamed });
    return renamed;
  });
}
