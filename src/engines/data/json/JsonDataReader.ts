import { analyzeJson, nestingDepth, type JsonIssue } from '../../json/JsonParser';
import { DataError } from '../DataError';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import type { NoOptions } from '../DataOptions';
import type { FormatReader, ReadResult } from '../FormatReader';
import { LossLog } from '../model/Loss';
import { withoutDuplicateKeys, type ValueNode } from '../model/ValueTree';

/**
 * Reads a JSON text with the strict reader of the JSON workshop (`analyzeJson`: positions,
 * raw numbers, keys written twice). The second value of a key written twice wins, as in
 * `JSON.parse`, and is reported (spec A8). No « Réparer » here (D-055 § 3).
 */
export class JsonDataReader implements FormatReader<NoOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  read(text: string): ReadResult {
    const losses = new LossLog();
    // A byte order mark left by an editor: JSON forbids it, the text is the same without.
    const tree = readJsonValue(text.replace(/^\u{feff}/u, ''), this.limits, losses);
    return { tree, losses: losses.list(), stats: {} };
  }
}

/**
 * One JSON value, deduplicated, its duplicate keys noted in `losses`.
 * @param lineOffset lines before this text (JSON Lines), added to the positions.
 * @throws DataError `empty`, `too-deep` or `invalid-source` (reason `json`).
 */
export function readJsonValue(
  text: string,
  limits: Pick<DataLimits, 'maxDepth'>,
  losses: LossLog,
  lineOffset = 0,
): ValueNode {
  if (nestingDepth(text) > limits.maxDepth) {
    throw new DataError('too-deep', { limit: limits.maxDepth });
  }
  const analysis = analyzeJson(text);
  if (analysis.status === 'empty') {
    throw new DataError('empty');
  }
  if (analysis.status === 'invalid') {
    const issue: JsonIssue = { ...analysis.issue, line: analysis.issue.line + lineOffset };
    throw new DataError('invalid-source', {
      reason: 'json',
      position: { line: issue.line, column: issue.column },
      jsonIssue: issue,
    });
  }
  for (const duplicate of analysis.duplicates) {
    losses.add('duplicate-key', {
      item: duplicate.key,
      where: String(duplicate.lines[1] + lineOffset),
    });
  }
  return analysis.duplicates.length === 0
    ? analysis.root
    : withoutDuplicateKeys(analysis.root).tree;
}
