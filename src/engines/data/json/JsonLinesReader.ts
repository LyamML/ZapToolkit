import { DataError } from '../DataError';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import type { NoOptions } from '../DataOptions';
import type { FormatReader, ReadResult } from '../FormatReader';
import { LossLog } from '../model/Loss';
import { arrayValue, type ValueNode } from '../model/ValueTree';
import { readJsonValue } from './JsonDataReader';

const BOM = '\u{feff}';

/**
 * Reads JSON Lines: one JSON value per line, empty lines skipped, all of them gathered in an
 * array. A line that does not read is named, with its column (spec § 2.4).
 */
export class JsonLinesReader implements FormatReader<NoOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  read(source: string): ReadResult {
    const text = source.startsWith(BOM) ? source.slice(1) : source;
    const losses = new LossLog();
    const items: ValueNode[] = [];
    let line = 0;
    let start = 0;
    while (start <= text.length) {
      const end = nextBreak(text, start);
      const content = text.slice(start, end);
      if (content.trim() !== '') {
        items.push(readJsonValue(content, this.limits, losses, line));
      }
      line += 1;
      start = end + 1;
    }
    if (items.length === 0) throw new DataError('empty');
    return { tree: arrayValue(items), losses: losses.list(), stats: { rows: items.length } };
  }
}

/** The end of the line that starts at `start` (a `\r` before `\n` stays in the line). */
function nextBreak(text: string, start: number): number {
  const index = text.indexOf('\n', start);
  return index === -1 ? text.length : index;
}
