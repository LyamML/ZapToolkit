import { DataError } from '../DataError';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';

/** One line of a CSV (several lines of text when a quoted cell holds line breaks). */
export interface CsvRecord {
  readonly cells: readonly string[];
  /** The line of the text where the record starts, from 1. */
  readonly line: number;
}

export interface ParseCsvOptions {
  /** One character. */
  readonly delimiter: string;
  /** Stop after this many records (the detection reads 20). */
  readonly maxRecords?: number;
  /** A sample: a quote still open at the end drops its record instead of failing. */
  readonly partial?: boolean;
  /** Text after a closing quote joins the cell (`"Dupont" Jean`) instead of failing. */
  readonly tolerant?: boolean;
  readonly limits?: Pick<DataLimits, 'maxCells' | 'maxColumns' | 'maxLineLength'>;
}

/** Signals the end of a sample cut inside a quoted cell. */
class SampleEnd extends Error {}

/**
 * Reads a delimited text (RFC 4180, any delimiter): quoted cells with `""` for a quote and
 * line breaks inside, CRLF, LF or CR between records. A quote inside an unquoted cell stays
 * as it is (`5" screen`), as spreadsheets read it. One pass over the text, slices only.
 * @throws DataError `invalid-source` (quote never closed, at its opening; text after a
 *   closing quote), `line-too-long`, `too-many-columns`, `too-many-cells`.
 */
export function parseCsv(text: string, options: ParseCsvOptions): CsvRecord[] {
  return new CsvScanner(text, options).records();
}

class CsvScanner {
  private index = 0;
  private line = 1;
  private lineStart = 0;
  private cellCount = 0;
  private readonly limits: Pick<DataLimits, 'maxCells' | 'maxColumns' | 'maxLineLength'>;

  constructor(
    private readonly text: string,
    private readonly options: ParseCsvOptions,
  ) {
    this.limits = options.limits ?? DATA_LIMITS;
  }

  records(): CsvRecord[] {
    const records: CsvRecord[] = [];
    const max = this.options.maxRecords ?? Number.POSITIVE_INFINITY;
    while (this.index < this.text.length && records.length < max) {
      const line = this.line;
      try {
        const cells = this.record();
        records.push({ cells, line });
      } catch (error) {
        if (error instanceof SampleEnd) break;
        throw error;
      }
    }
    return records;
  }

  private record(): string[] {
    const start = this.index;
    const startLine = this.line;
    const cells: string[] = [];
    for (;;) {
      cells.push(this.text[this.index] === '"' ? this.quoted() : this.unquoted());
      if (this.index - start > this.limits.maxLineLength) {
        throw new DataError('line-too-long', {
          position: { line: startLine, column: 1 },
          limit: this.limits.maxLineLength,
        });
      }
      const char = this.text[this.index];
      if (char === this.options.delimiter) {
        this.index += 1;
        continue;
      }
      if (char !== undefined) this.lineBreak();
      break;
    }
    this.count(cells.length);
    return cells;
  }

  private count(columns: number): void {
    if (columns > this.limits.maxColumns) {
      throw new DataError('too-many-columns', { limit: this.limits.maxColumns });
    }
    this.cellCount += columns;
    if (this.cellCount > this.limits.maxCells) {
      throw new DataError('too-many-cells', { limit: this.limits.maxCells });
    }
  }

  /** Skips one line break (`\r\n`, `\n` or `\r`) at the current place. */
  private lineBreak(): void {
    this.index += this.text[this.index] === '\r' && this.text[this.index + 1] === '\n' ? 2 : 1;
    this.line += 1;
    this.lineStart = this.index;
  }

  private unquoted(): string {
    const { text } = this;
    const delimiter = this.options.delimiter;
    let end = this.index;
    while (end < text.length) {
      const char = text[end];
      if (char === delimiter || char === '\n' || char === '\r') break;
      end += 1;
    }
    const cell = text.slice(this.index, end);
    this.index = end;
    return cell;
  }

  private quoted(): string {
    const { text } = this;
    const opening = { line: this.line, column: this.index - this.lineStart + 1 };
    this.index += 1;
    let cell = '';
    for (;;) {
      const quote = text.indexOf('"', this.index);
      if (quote === -1) {
        if (this.options.partial === true) throw new SampleEnd();
        throw new DataError('invalid-source', {
          reason: 'csv-unclosed-quote',
          position: opening,
        });
      }
      this.countLines(this.index, quote);
      cell += text.slice(this.index, quote);
      this.index = quote + 1;
      if (text[this.index] === '"') {
        cell += '"';
        this.index += 1;
        continue;
      }
      break;
    }
    if (this.options.tolerant === true) return cell + this.unquoted();
    this.afterQuote();
    return cell;
  }

  /** After a closing quote: spaces, then a delimiter, a line break or the end. */
  private afterQuote(): void {
    const { text } = this;
    const delimiter = this.options.delimiter;
    while (
      (text[this.index] === ' ' || text[this.index] === '\t') &&
      text[this.index] !== delimiter
    ) {
      this.index += 1;
    }
    const char = text[this.index];
    if (char !== undefined && char !== delimiter && char !== '\n' && char !== '\r') {
      throw new DataError('invalid-source', {
        reason: 'csv-text-after-quote',
        position: { line: this.line, column: this.index - this.lineStart + 1 },
      });
    }
  }

  /** Counts the line breaks inside a quoted cell, for the positions that follow. */
  private countLines(from: number, to: number): void {
    const { text } = this;
    for (let at = from; at < to; at += 1) {
      const char = text[at];
      if (char === '\n' || (char === '\r' && text[at + 1] !== '\n')) {
        this.line += 1;
        this.lineStart = at + 1;
      }
    }
  }
}
