import type { JsonNode } from '../../json/JsonNode';
import { printJson } from '../../json/JsonPrinter';
import { utf8Length } from '../../json/JsonParser';
import { DataError } from '../DataError';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import { eol, type JsonLinesWriteOptions, type JsonWriteOptions } from '../DataOptions';
import type { FormatWriter, WriteResult } from '../FormatWriter';
import type { ValueNode } from '../model/ValueTree';
import { safeJsonTree } from './SafeJson';

/**
 * Writes JSON with the printer of the JSON workshop (spec § 6.1): numbers exactly as read,
 * strings written again from their value with hidden characters escaped.
 */
export class JsonDataWriter implements FormatWriter<JsonWriteOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  write(tree: ValueNode, options: JsonWriteOptions): WriteResult {
    checkEstimate(tree, this.limits);
    const text = printJson(safeJsonTree(tree), {
      ...(options.indent === 'minify' ? {} : { indent: options.indent }),
      sortKeys: options.sortKeys,
    });
    return { text: finish(text, options.lineEnding === 'crlf', this.limits), losses: [] };
  }
}

/**
 * Writes JSON Lines: one line per element of a root array; any other root gives one line,
 * and says so (spec § 2.4).
 */
export class JsonLinesWriter implements FormatWriter<JsonLinesWriteOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  write(tree: ValueNode, options: JsonLinesWriteOptions): WriteResult {
    checkEstimate(tree, this.limits);
    const items = tree.kind === 'array' ? tree.items : [tree];
    const lineEnd = eol(options.lineEnding);
    const text = items
      .map((item) => printJson(safeJsonTree(item), { sortKeys: options.sortKeys }) + lineEnd)
      .join('');
    return {
      text: finish(text, false, this.limits),
      losses: tree.kind === 'array' ? [] : [{ kind: 'single-line-output', count: 1 }],
      rows: items.length,
    };
  }
}

/**
 * Refuses, before printing, a tree whose JSON would surely pass the output limit: the
 * length of its texts alone is a lower bound.
 * @throws DataError `output-too-large`.
 */
function checkEstimate(tree: ValueNode, limits: DataLimits): void {
  let bytes = 0;
  const stack: JsonNode[] = [tree];
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (node.kind === 'object') {
      for (const entry of node.entries) {
        bytes += entry.key.length + 3;
        stack.push(entry.value);
      }
    } else if (node.kind === 'array') {
      bytes += node.items.length;
      for (const item of node.items) stack.push(item);
    } else {
      bytes += node.kind === 'string' ? node.value.length + 2 : 4;
    }
    if (bytes > limits.maxOutputBytes) {
      throw new DataError('output-too-large', { limit: limits.maxOutputBytes });
    }
  }
}

/** Line endings, a final line break, then the exact size check. */
function finish(text: string, crlf: boolean, limits: DataLimits): string {
  const lines = crlf ? text.replaceAll('\n', '\r\n') : text;
  const out = lines.endsWith('\n') || lines === '' ? lines : `${lines}${crlf ? '\r\n' : '\n'}`;
  if (utf8Length(out) > limits.maxOutputBytes) {
    throw new DataError('output-too-large', { limit: limits.maxOutputBytes });
  }
  return out;
}
