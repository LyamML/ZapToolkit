import { isHidden } from '../../codegen/LiteralEscaper';
import type { JsonObject } from '../../json/JsonNode';
import { codePointName, DataError } from '../DataError';
import { DATA_LIMITS, type DataLimits } from '../DataLimits';
import { eol, type TomlWriteOptions } from '../DataOptions';
import type { FormatWriter, WriteResult } from '../FormatWriter';
import { LossLog } from '../model/Loss';
import { pathText, utf16Escape, type PathStep, type ValueNode } from '../model/ValueTree';
import { OutputBuffer } from '../text/OutputBuffer';

const BARE_KEY = /^[A-Za-z0-9_-]+$/;
const INTEGER = /^-?\d+$/;
const INT64_MIN = -(2n ** 63n);
const INT64_MAX = 2n ** 63n - 1n;

const NAMED_ESCAPES: Readonly<Record<string, string>> = {
  '\\': '\\\\',
  '"': '\\"',
  '\b': '\\b',
  '\t': '\\t',
  '\n': '\\n',
  '\f': '\\f',
  '\r': '\\r',
};

/** A TOML basic string: quotes, backslashes, controls and hidden characters escaped. */
export function tomlString(text: string, where: readonly PathStep[] = []): string {
  let out = '"';
  for (const char of text) {
    const named = NAMED_ESCAPES[char];
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0xd800 && code <= 0xdfff) {
      // Half of a surrogate pair: TOML escapes only whole characters (E9).
      throw new DataError('not-representable', {
        path: pathText(where),
        unrepresentable: 'toml-character',
        character: codePointName(char),
      });
    }
    if (named !== undefined) {
      out += named;
    } else if (char !== ' ' && isHidden(char)) {
      out += code > 0xffff ? `\\U${code.toString(16).padStart(8, '0')}` : utf16Escape(char);
    } else {
      out += char;
    }
  }
  return `${out}"`;
}

function tomlKey(key: string, where: readonly PathStep[] = []): string {
  return BARE_KEY.test(key) ? key : tomlString(key, where);
}

/** Where a value goes: plain keys first, then tables, then arrays of tables. */
const RANK = { plain: 0, table: 1, array: 2 } as const;

/**
 * Writes the common tree as TOML 1.0 (spec § 2.4, § 5.6): an object at the root; plain keys
 * first, then `[tables]` and `[[arrays of tables]]`; numbers with a point or an exponent are
 * floats, others integers within 64 bits; `null` left out of objects (and reported) or
 * refused, and always refused in an array (E8).
 */
export class TomlWriter implements FormatWriter<TomlWriteOptions> {
  constructor(private readonly limits: DataLimits = DATA_LIMITS) {}

  write(tree: ValueNode, options: TomlWriteOptions): WriteResult {
    if (tree.kind !== 'object') throw new DataError('toml-root');
    const losses = new LossLog();
    const run = new TomlRun(options, new OutputBuffer(this.limits.maxOutputBytes), losses);
    run.table(tree, [], [], undefined);
    return { text: run.text(), losses: losses.list() };
  }
}

class TomlRun {
  private readonly lineEnd: string;
  private started = false;

  constructor(
    private readonly options: TomlWriteOptions,
    private readonly out: OutputBuffer,
    private readonly losses: LossLog,
  ) {
    this.lineEnd = eol(options.lineEnding);
  }

  text(): string {
    return this.out.toString();
  }

  private line(text: string): void {
    this.out.push(text, this.lineEnd);
    this.started = true;
  }

  /**
   * @param keys the header path (`a.b`).
   * @param where the path of the messages, array indexes included.
   */
  table(
    node: JsonObject,
    keys: readonly string[],
    where: readonly PathStep[],
    header: string | undefined,
  ): void {
    const plain: [string, ValueNode][] = [];
    const tables: [string, JsonObject][] = [];
    const arrays: [string, JsonObject[]][] = [];
    const ranks: number[] = [];
    for (const { key, value } of node.entries) {
      if (value.kind === 'null') {
        this.dropNull([...where, key]);
      } else if (value.kind === 'object' && value.entries.length > 0) {
        ranks.push(RANK.table);
        tables.push([key, value]);
      } else if (
        value.kind === 'array' &&
        value.items.length > 0 &&
        value.items.every((item) => item.kind === 'object')
      ) {
        ranks.push(RANK.array);
        arrays.push([key, value.items as JsonObject[]]);
      } else {
        ranks.push(RANK.plain);
        plain.push([key, value]);
      }
    }
    if (ranks.some((rank, index) => index > 0 && rank < (ranks[index - 1] ?? 0))) {
      const path = pathText(where);
      this.losses.add('toml-key-order', path === '' ? {} : { where: path });
    }
    // `[a]` holding only sub-tables is implied by `[a.b]`; an array item always has its header.
    const implied =
      !header?.startsWith('[[') && plain.length === 0 && tables.length + arrays.length > 0;
    if (header !== undefined && !implied) {
      if (this.started) this.line('');
      this.line(header);
    }
    for (const [key, value] of plain) {
      this.line(`${tomlKey(key, where)} = ${this.inline(value, [...where, key])}`);
    }
    const headerOf = (path: readonly string[]): string =>
      path.map((part) => tomlKey(part, where)).join('.');
    for (const [key, value] of tables) {
      const path = [...keys, key];
      this.table(value, path, [...where, key], `[${headerOf(path)}]`);
    }
    for (const [key, items] of arrays) {
      const path = [...keys, key];
      items.forEach((item, index) => {
        this.table(item, path, [...where, key, index], `[[${headerOf(path)}]]`);
      });
    }
  }

  private dropNull(where: readonly PathStep[]): void {
    if (this.options.nulls === 'error') {
      throw new DataError('toml-null', { path: pathText(where) });
    }
    this.losses.add('toml-null-dropped', { where: pathText(where) });
  }

  private inline(node: ValueNode, where: readonly PathStep[]): string {
    switch (node.kind) {
      case 'string':
        return tomlString(node.value, where);
      case 'number':
        if (!Number.isFinite(Number(node.raw))) {
          this.losses.add('number-too-large', { item: node.raw });
        }
        return integerOrFloat(node.raw, where);
      case 'boolean':
        return node.value ? 'true' : 'false';
      case 'null':
        throw new DataError('toml-null', { path: pathText(where) });
      case 'array':
        return `[${node.items.map((item, index) => this.inline(item, [...where, index])).join(', ')}]`;
      case 'object': {
        const parts: string[] = [];
        for (const { key, value } of node.entries) {
          if (value.kind === 'null') {
            this.dropNull([...where, key]);
          } else {
            parts.push(`${tomlKey(key, where)} = ${this.inline(value, [...where, key])}`);
          }
        }
        return parts.length === 0 ? '{}' : `{ ${parts.join(', ')} }`;
      }
    }
  }
}

/** An integer must fit in 64 bits (E9); a JSON float is already a valid TOML float. */
function integerOrFloat(raw: string, where: readonly PathStep[]): string {
  if (INTEGER.test(raw)) {
    const value = BigInt(raw);
    if (value < INT64_MIN || value > INT64_MAX) {
      throw new DataError('not-representable', {
        path: pathText(where),
        unrepresentable: 'integer-range',
      });
    }
  }
  return raw;
}
