import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import { eol, isValidDelimiter, type DelimitedWriteOptions } from '../DataOptions';
import type { FormatWriter, WriteResult } from '../FormatWriter';
import { LossLog } from '../model/Loss';
import type { ValueNode } from '../model/ValueTree';
import { shapeTable, type TableCell } from '../table/TableShaper';
import { OutputBuffer } from '../text/OutputBuffer';
import { guardFormula } from './FormulaGuard';

const BOM = '\u{feff}';

/**
 * Writes rows as a delimited text (spec § 2.3): quotes doubled, cells quoted when needed
 * (delimiter, quote, line break, spaces at an edge) or always; header, BOM and line endings
 * as asked. The formula guard is on by default and every cell it changes is counted.
 */
export class CsvWriter implements FormatWriter<DelimitedWriteOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  write(tree: ValueNode, given: DelimitedWriteOptions): WriteResult {
    const options = isValidDelimiter(given.delimiter) ? given : { ...given, delimiter: ',' };
    const losses = new LossLog();
    const table = shapeTable(tree, losses, this.limits);
    const out = new OutputBuffer(this.limits.maxOutputBytes);
    const lineEnd = eol(options.lineEnding);
    if (options.bom) out.push(BOM);
    const writeRow = (cells: readonly TableCell[]): void => {
      out.push(
        cells.map((cell) => this.field(cell, options, losses)).join(options.delimiter),
        lineEnd,
      );
    };
    if (options.header && table.header !== undefined && table.header.length > 0) {
      writeRow(table.header.map((name) => ({ text: name, isText: true })));
    }
    for (const row of table.rows) writeRow(row);
    const columns =
      table.header?.length ?? table.rows.reduce((widest, row) => Math.max(widest, row.length), 0);
    return { text: out.toString(), losses: losses.list(), rows: table.rows.length, columns };
  }

  private field(cell: TableCell, options: DelimitedWriteOptions, losses: LossLog): string {
    let text = cell.text;
    if (options.formulaGuard && cell.isText) {
      const guarded = guardFormula(text);
      if (guarded !== undefined) {
        losses.add('formula-neutralized');
        text = guarded;
      }
    }
    return quoteField(text, options.delimiter, options.quote === 'always');
  }
}

/**
 * A cell as a field of a delimited text: quoted, its quotes doubled, when it holds the
 * delimiter, a quote, a line break or spaces at an edge (or always, when asked).
 */
export function quoteField(text: string, delimiter: string, always = false): string {
  const needsQuotes =
    always || text.includes(delimiter) || /["\r\n]/.test(text) || text !== text.trim();
  return needsQuotes ? `"${text.replaceAll('"', '""')}"` : text;
}
