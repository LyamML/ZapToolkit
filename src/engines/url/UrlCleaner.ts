import { readUrl } from './UrlParts';
import { trackingGroupOf, type TrackingGroupId } from './Tracking';

export interface CleanOptions {
  /** Names to remove as well, in lower case (see `parseNames`). */
  readonly extra?: readonly string[];
}

/** A parameter that was removed. */
export interface RemovedParam {
  readonly name: string;
  readonly value: string;
  /** The tracking group it belongs to; none when it came from the user's own list. */
  readonly group: TrackingGroupId | undefined;
}

export type CleanRow =
  | {
      readonly kind: 'cleaned';
      readonly input: string;
      readonly output: string;
      readonly removed: readonly RemovedParam[];
      readonly assumedScheme: boolean;
    }
  | { readonly kind: 'unchanged'; readonly input: string; readonly output: string }
  | {
      readonly kind: 'invalid';
      readonly input: string;
      readonly reason: 'invalid' | 'several';
    };

/** Names typed apart by commas, spaces or line breaks: lower case, each one once. */
export function parseNames(text: string): string[] {
  const names = text
    .split(/[\s,;]+/)
    .filter((name) => name !== '')
    .map((name) => name.toLowerCase());
  return [...new Set(names)];
}

/**
 * An address without its tracking parameters. What is left is written as it was: only the
 * trackers go, and an address with none comes back untouched.
 */
export function cleanUrl(text: string, options: CleanOptions = {}): CleanRow {
  const input = text.trim();
  const read = readUrl(input);
  if (!read.ok) {
    return { kind: 'invalid', input, reason: read.reason === 'several' ? 'several' : 'invalid' };
  }
  const extra = options.extra ?? [];
  const removed: RemovedParam[] = [];
  const kept = read.parts.params.filter((param) => {
    const group = trackingGroupOf(param.name, read.parts.host)?.id;
    const own = extra.includes(param.name.toLowerCase());
    if (group === undefined && !own) return true;
    removed.push({ name: param.name, value: param.value, group });
    return false;
  });
  if (removed.length === 0) return { kind: 'unchanged', input, output: input };
  const built = read.parts.with({ params: kept }).build();
  if (!built.ok) return { kind: 'invalid', input, reason: 'invalid' };
  return {
    kind: 'cleaned',
    input,
    output: built.href,
    removed,
    assumedScheme: read.assumedScheme,
  };
}

/** One address per line; empty lines are skipped. */
export function cleanLines(text: string, options: CleanOptions = {}): CleanRow[] {
  return text
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '')
    .map((line) => cleanUrl(line, options));
}

/** The cleaned addresses, one per line; one that could not be read stays as written. */
export function cleanedText(rows: readonly CleanRow[]): string {
  return rows.map((row) => (row.kind === 'invalid' ? row.input : row.output)).join('\n');
}
