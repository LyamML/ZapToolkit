import { CSV_WORKSHOP_LIMITS, type CsvWorkshopLimits } from '../CsvWorkshopLimits';
import { CsvWorkshopError } from '../CsvWorkshopError';
import { GrowableUint32 } from './GrowableUint32';

/** A fault of quoting met while reading; the file opens anyway (E2, spec § 2.4). */
export interface QuoteFault {
  readonly kind: 'unclosed-quote' | 'text-after-quote';
  /** The record, from 0 (header included). */
  readonly record: number;
  /** The cell of the record, from 0. */
  readonly cell: number;
  /** The line of the text, from 1. */
  readonly line: number;
}

/** How many line breaks of each kind separate the records. */
export interface LineEndingCounts {
  readonly crlf: number;
  readonly lf: number;
  readonly cr: number;
}

/**
 * A delimited text read into positions (spec § 6.1, § 6.2): each cell is a slice of the
 * source, so a 50 MB file costs a few typed arrays, not millions of strings. Only the cells
 * whose value is not their slice (doubled quotes, text after a closing quote) are kept as
 * strings. Records keep their own place in the source, line break included, so that a file
 * saved « as received » is the same bytes.
 */
export interface CsvScan {
  readonly text: string;
  readonly delimiter: string;
  readonly recordCount: number;
  /** Where each record starts in the source; one more entry, the end of the text. */
  readonly recordStart: Uint32Array;
  /** The line of the text each record starts on, from 1. */
  readonly recordLine: Uint32Array;
  /** The first cell of each record; one more entry, the number of cells. */
  readonly recordCells: Uint32Array;
  readonly cellStart: Uint32Array;
  readonly cellEnd: Uint32Array;
  /** Values that are not the slice of their cell, by cell index. */
  readonly values: ReadonlyMap<number, string>;
  readonly faults: readonly QuoteFault[];
  readonly lineEndings: LineEndingCounts;
}

export interface ScanOptions {
  /** One character. */
  readonly delimiter: string;
  readonly limits?: Pick<CsvWorkshopLimits, 'maxCells' | 'maxColumns' | 'maxLineLength'>;
  /** Called every few thousand records with the characters read so far. */
  readonly onProgress?: (read: number, records: number) => void;
}

const QUOTE = 0x22;
const LF = 0x0a;
const CR = 0x0d;
const SPACE = 0x20;
const TAB = 0x09;
const PROGRESS_EVERY = 32_768;

/**
 * Reads a delimited text in a tolerant way (spec § 2.4, studies § 8.2): RFC 4180 quoting,
 * any line break, and every fault noted instead of stopping. A quote never closed (or that
 * would close past the length of a line) is read as a plain character up to the end of its
 * line, and the reading goes on at the next line; text after a closing quote stays in the
 * cell. Only the limits stop it.
 * @throws CsvWorkshopError `too-many-cells`, `too-many-columns`, `line-too-long`.
 */
export function scanCsv(text: string, options: ScanOptions): CsvScan {
  return new Scanner(text, options).scan();
}

class Scanner {
  private index = 0;
  private line = 1;
  private readonly delimiter: number;
  private readonly limits: Pick<CsvWorkshopLimits, 'maxCells' | 'maxColumns' | 'maxLineLength'>;
  private readonly recordStart = new GrowableUint32();
  private readonly recordLine = new GrowableUint32();
  private readonly recordCells = new GrowableUint32();
  private readonly cellStart = new GrowableUint32(4096);
  private readonly cellEnd = new GrowableUint32(4096);
  private readonly values = new Map<number, string>();
  private readonly faults: QuoteFault[] = [];
  private readonly endings = { crlf: 0, lf: 0, cr: 0 };

  constructor(
    private readonly text: string,
    private readonly options: ScanOptions,
  ) {
    this.delimiter = options.delimiter.charCodeAt(0);
    this.limits = options.limits ?? CSV_WORKSHOP_LIMITS;
  }

  scan(): CsvScan {
    const { text } = this;
    let records = 0;
    while (this.index < text.length) {
      this.record(records);
      records += 1;
      if (records % PROGRESS_EVERY === 0) this.options.onProgress?.(this.index, records);
    }
    this.recordStart.push(text.length);
    this.recordCells.push(this.cellStart.length);
    return {
      text,
      delimiter: this.options.delimiter,
      recordCount: records,
      recordStart: this.recordStart.finish(),
      recordLine: this.recordLine.finish(),
      recordCells: this.recordCells.finish(),
      cellStart: this.cellStart.finish(),
      cellEnd: this.cellEnd.finish(),
      values: this.values,
      faults: this.faults,
      lineEndings: { ...this.endings },
    };
  }

  private record(record: number): void {
    const start = this.index;
    const line = this.line;
    this.recordStart.push(start);
    this.recordLine.push(line);
    this.recordCells.push(this.cellStart.length);
    let cells = 0;
    for (;;) {
      if (this.text.charCodeAt(this.index) === QUOTE) {
        this.quoted(record, cells, start);
      } else {
        this.unquoted();
      }
      cells += 1;
      if (this.index - start > this.limits.maxLineLength) {
        throw new CsvWorkshopError('line-too-long', { line, limit: this.limits.maxLineLength });
      }
      const code = this.text.charCodeAt(this.index);
      if (code === this.delimiter) {
        this.index += 1;
        continue;
      }
      if (code === LF || code === CR) this.lineBreak(code);
      break;
    }
    if (cells > this.limits.maxColumns) {
      throw new CsvWorkshopError('too-many-columns', { limit: this.limits.maxColumns });
    }
    if (this.cellStart.length > this.limits.maxCells) {
      throw new CsvWorkshopError('too-many-cells', { limit: this.limits.maxCells });
    }
  }

  private lineBreak(code: number): void {
    if (code === CR && this.text.charCodeAt(this.index + 1) === LF) {
      this.endings.crlf += 1;
      this.index += 2;
    } else {
      if (code === CR) this.endings.cr += 1;
      else this.endings.lf += 1;
      this.index += 1;
    }
    this.line += 1;
  }

  /** The end of the cell that starts here, read as plain text. */
  private plainEnd(from: number): number {
    const { text } = this;
    let end = from;
    while (end < text.length) {
      const code = text.charCodeAt(end);
      if (code === this.delimiter || code === LF || code === CR) break;
      end += 1;
    }
    return end;
  }

  private unquoted(): void {
    const end = this.plainEnd(this.index);
    this.push(this.index, end);
    this.index = end;
  }

  private quoted(record: number, cell: number, recordStart: number): void {
    const { text } = this;
    const opening = this.index;
    const lineOfQuote = this.line;
    let from = opening + 1;
    let escaped = false;
    let closing = -1;
    for (;;) {
      const quote = text.indexOf('"', from);
      if (quote === -1 || quote - recordStart > this.limits.maxLineLength) break;
      if (text.charCodeAt(quote + 1) === QUOTE) {
        escaped = true;
        from = quote + 2;
        continue;
      }
      closing = quote;
      break;
    }
    if (closing === -1) {
      // Never closed: the quote is a plain character, the reading goes on at the next line.
      this.faults.push({ kind: 'unclosed-quote', record, cell, line: lineOfQuote });
      this.unquoted();
      return;
    }
    this.countLines(opening + 1, closing);
    const index = this.push(opening + 1, closing);
    const content = escaped ? text.slice(opening + 1, closing).replaceAll('""', '"') : undefined;
    this.index = closing + 1;
    while (
      (text.charCodeAt(this.index) === SPACE || text.charCodeAt(this.index) === TAB) &&
      text.charCodeAt(this.index) !== this.delimiter
    ) {
      this.index += 1;
    }
    const after = text.charCodeAt(this.index);
    if (this.index < text.length && after !== this.delimiter && after !== LF && after !== CR) {
      // Text after the closing quote: kept in the cell, as spreadsheets do.
      this.faults.push({ kind: 'text-after-quote', record, cell, line: this.line });
      const end = this.plainEnd(this.index);
      this.values.set(
        index,
        (content ?? text.slice(opening + 1, closing)) + text.slice(closing + 1, end),
      );
      this.index = end;
      return;
    }
    if (content !== undefined) this.values.set(index, content);
  }

  /** Adds a cell; its index. */
  private push(start: number, end: number): number {
    const index = this.cellStart.length;
    this.cellStart.push(start);
    this.cellEnd.push(end);
    return index;
  }

  /** Counts the line breaks inside a quoted cell, for the lines of the records that follow. */
  private countLines(from: number, to: number): void {
    const { text } = this;
    for (let at = from; at < to; at += 1) {
      const code = text.charCodeAt(at);
      if (code === LF || (code === CR && text.charCodeAt(at + 1) !== LF)) this.line += 1;
    }
  }
}
