import { parse, TomlDate, TomlError } from 'smol-toml';

import { DataError } from '../DataError';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import type { NoOptions } from '../DataOptions';
import type { FormatReader, ReadResult } from '../FormatReader';
import { LossLog } from '../model/Loss';
import {
  arrayValue,
  booleanValue,
  member,
  nullValue,
  numberValue,
  objectValue,
  stringValue,
  type ValueNode,
} from '../model/ValueTree';
import { scanToml, type TomlScan } from './TomlScan';

/** A double as JSON writes it, keeping it a float: `1` → `1.0`. */
export function floatText(value: number): string {
  if (Object.is(value, -0)) return '-0.0';
  return Number.isInteger(value) && Math.abs(value) < 1e21 ? value.toFixed(1) : String(value);
}

/**
 * Reads TOML 1.0 with `smol-toml` (spec § 2.4): integers exact (`BigInt`), dates and times
 * as ISO 8601 texts, `inf` and `nan` as text; each of these is reported. The depth is
 * measured before the parser runs.
 */
export class TomlReader implements FormatReader<NoOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  read(text: string): ReadResult {
    const scan = scanToml(text);
    if (scan.depth > this.limits.maxDepth) {
      throw new DataError('too-deep', { limit: this.limits.maxDepth });
    }
    let table: Record<string, unknown>;
    try {
      table = parse(text, {
        integersAsBigInt: true,
        maxDepth: this.limits.maxDepth,
        unsafeKeyBehaviour: 'keep',
      });
    } catch (error) {
      if (error instanceof TomlError) {
        throw new DataError('invalid-source', {
          reason: /redefine|already/i.test(error.message) ? 'toml-duplicate-key' : 'toml-syntax',
          position: { line: error.line, column: error.column },
        });
      }
      throw error;
    }
    const losses = new LossLog();
    const tree = new TomlWalk(this.limits, losses, writtenForms(scan)).value(table, 0);
    if (scan.comments > 0) losses.add('comments-dropped', { count: scan.comments });
    return { tree, losses: losses.list(), stats: {} };
  }
}

/** A key for a number: `-0` apart from `0`. */
function numberKey(value: number): string {
  return Object.is(value, -0) ? '-0' : String(value);
}

/** A float as written, in JSON: no `_`, no `+` in front. */
function jsonFloat(written: string): string {
  return written.replaceAll('_', '').replace(/^\+/, '');
}

/** The value of a float as written: `inf` and `nan` too. */
function floatValue(written: string): number {
  const bare = written.replace(/^[+-]/, '');
  if (bare === 'inf') return written.startsWith('-') ? -Infinity : Infinity;
  if (bare === 'nan') return Number.NaN;
  return Number(jsonFloat(written));
}

/**
 * How each date and float was written, by the value the parser gives: `undefined` when one
 * value was written in two ways (the walk then cannot tell which is which).
 */
function writtenForms(scan: TomlScan): ReadonlyMap<string, string | undefined> {
  const forms = new Map<string, string | undefined>();
  const note = (key: string, written: string): void => {
    forms.set(key, forms.has(key) && forms.get(key) !== written ? undefined : written);
  };
  for (const written of scan.dates) {
    try {
      note(`d:${new TomlDate(written).toISOString()}`, written);
    } catch {
      // Not a date after all: a bare key such as `2024-01-01-notes`.
    }
  }
  for (const written of scan.floats) note(`n:${numberKey(floatValue(written))}`, written);
  return forms;
}

class TomlWalk {
  constructor(
    private readonly limits: DataLimits,
    private readonly losses: LossLog,
    private readonly forms: ReadonlyMap<string, string | undefined>,
  ) {}

  value(value: unknown, depth: number): ValueNode {
    if (depth > this.limits.maxDepth) {
      throw new DataError('too-deep', { limit: this.limits.maxDepth });
    }
    if (value instanceof TomlDate) {
      this.losses.add('toml-datetime-as-text');
      const iso = value.toISOString();
      return stringValue(this.forms.get(`d:${iso}`) ?? iso);
    }
    switch (typeof value) {
      case 'string':
        return stringValue(value);
      case 'boolean':
        return booleanValue(value);
      case 'bigint':
        return numberValue(value.toString());
      case 'number': {
        const written = this.forms.get(`n:${numberKey(value)}`);
        if (written !== undefined && !/[in]/.test(written)) return numberValue(jsonFloat(written));
        if (!Number.isFinite(value)) {
          const text = Number.isNaN(value) ? 'nan' : value > 0 ? 'inf' : '-inf';
          this.losses.add('non-finite-number', { item: text });
          return stringValue(text);
        }
        return numberValue(floatText(value));
      }
      default:
        break;
    }
    if (Array.isArray(value)) {
      return arrayValue(value.map((item: unknown) => this.value(item, depth + 1)));
    }
    if (typeof value === 'object' && value !== null) {
      // The library's tables have no prototype: `__proto__` is an own key here.
      const table = value as Record<string, unknown>;
      return objectValue(
        Object.keys(table).map((key) => member(key, this.value(table[key], depth + 1))),
      );
    }
    return nullValue();
  }
}
