import { JsonError } from './JsonError';
import { analyzeJson } from './JsonParser';
import { LineIndex } from './LineIndex';

/** The faults Zap corrects without guessing (spec E2). */
export type RepairKind =
  'single-quotes' | 'smart-quotes' | 'trailing-comma' | 'comment' | 'unquoted-key' | 'literal';

/** One kind of correction: how many, and on which lines (from 1, in the text before). */
export interface RepairChange {
  readonly kind: RepairKind;
  readonly count: number;
  readonly lines: readonly number[];
}

export interface RepairResult {
  readonly text: string;
  readonly changes: readonly RepairChange[];
}

const KEEP_WORDS = new Set(['true', 'false', 'null']);
const NULL_WORDS = new Set(['NaN', 'Infinity', 'undefined']);

/** Thrown inside the scan when a fault is not one Zap knows how to correct. */
class CannotRepair extends Error {}

/**
 * Corrects the known faults of a text (single quotes, typographic quotes, trailing commas,
 * comments, unquoted keys, `NaN` / `Infinity` / `undefined`) and lists what changed.
 * Returns `undefined` when the result would still not be valid JSON: Zap does not guess.
 */
export function repairJson(text: string): RepairResult | undefined {
  const lines = new LineIndex(text);
  const fixes: { kind: RepairKind; line: number }[] = [];
  let out: string;
  try {
    out = new RepairScanner(text, (kind, offset) =>
      fixes.push({ kind, line: lines.at(offset).line }),
    ).run();
  } catch (error) {
    if (error instanceof CannotRepair) {
      return undefined;
    }
    throw error;
  }
  if (fixes.length === 0 || !isValid(out)) {
    return undefined;
  }
  return { text: out, changes: group(fixes) };
}

/** Valid JSON, within the size and depth limits. */
function isValid(text: string): boolean {
  try {
    return analyzeJson(text).status === 'valid';
  } catch (error) {
    if (error instanceof JsonError) {
      return false;
    }
    throw error;
  }
}

function group(fixes: readonly { kind: RepairKind; line: number }[]): RepairChange[] {
  const byKind = new Map<RepairKind, number[]>();
  for (const { kind, line } of fixes) {
    const lines = byKind.get(kind);
    if (lines === undefined) {
      byKind.set(kind, [line]);
    } else {
      lines.push(line);
    }
  }
  return [...byKind].map(([kind, all]) => ({ kind, count: all.length, lines: [...new Set(all)] }));
}

/** Copies the text, character by character, correcting what it recognises. */
class RepairScanner {
  private index = 0;
  private out = '';

  constructor(
    private readonly text: string,
    private readonly note: (kind: RepairKind, offset: number) => void,
  ) {}

  run(): string {
    while (this.index < this.text.length) {
      this.step();
    }
    return this.out;
  }

  private step(): void {
    const char = this.text[this.index] ?? '';
    const next = this.text[this.index + 1] ?? '';
    if (char === '"') {
      this.copyString();
    } else if (char === "'") {
      this.quoted("'", "'", 'single-quotes');
    } else if (char === '“') {
      this.quoted('“', '”', 'smart-quotes');
    } else if (char === '/' && (next === '/' || next === '*')) {
      this.note('comment', this.index);
      this.skipComment();
    } else if (char === ',' && this.closesNext()) {
      this.note('trailing-comma', this.index);
      this.index += 1;
    } else if (/\d/.test(char)) {
      this.copyNumber();
    } else if (/[A-Za-z_$]/.test(char)) {
      this.word();
    } else {
      this.out += char;
      this.index += 1;
    }
  }

  private copyString(): void {
    const start = this.index;
    this.index += 1;
    while (this.index < this.text.length && this.text[this.index] !== '"') {
      this.index += this.text[this.index] === '\\' ? 2 : 1;
    }
    this.index += 1;
    this.out += this.text.slice(start, this.index);
  }

  /** A number, exponent included: its `e` is not a word. */
  private copyNumber(): void {
    const start = this.index;
    while (/[\d.eE+-]/.test(this.text[this.index] ?? '')) {
      this.index += 1;
    }
    this.out += this.text.slice(start, this.index);
  }

  /** A string between other quotes, written again between double quotes. */
  private quoted(open: string, close: string, kind: RepairKind): void {
    this.note(kind, this.index);
    let value = '';
    this.index += open.length;
    for (;;) {
      const char = this.text[this.index];
      if (char === undefined || char === '\n') {
        throw new CannotRepair();
      }
      this.index += 1;
      if (char === close) {
        break;
      }
      if (char === '\\') {
        const escaped = this.text[this.index] ?? '';
        this.index += 1;
        value += escaped === "'" ? "'" : `\\${escaped}`;
      } else {
        value += char === '"' ? '\\"' : char;
      }
    }
    this.out += `"${value}"`;
  }

  private skipComment(): void {
    if (this.text[this.index + 1] === '/') {
      const end = this.text.indexOf('\n', this.index);
      this.index = end === -1 ? this.text.length : end;
      return;
    }
    const end = this.text.indexOf('*/', this.index + 2);
    if (end === -1) {
      throw new CannotRepair();
    }
    this.index = end + 2;
  }

  /** Whether the next thing after a comma, comments skipped, closes an object or array. */
  private closesNext(): boolean {
    let index = this.index + 1;
    for (;;) {
      while (/\s/.test(this.text[index] ?? '')) {
        index += 1;
      }
      if (this.text.startsWith('//', index)) {
        const end = this.text.indexOf('\n', index);
        index = end === -1 ? this.text.length : end;
      } else if (this.text.startsWith('/*', index)) {
        const end = this.text.indexOf('*/', index + 2);
        index = end === -1 ? this.text.length : end + 2;
      } else {
        const char = this.text[index];
        return char === '}' || char === ']';
      }
    }
  }

  private word(): void {
    const start = this.index;
    while (/[\w$]/.test(this.text[this.index] ?? '')) {
      this.index += 1;
    }
    const word = this.text.slice(start, this.index);
    if (KEEP_WORDS.has(word)) {
      this.out += word;
    } else if (NULL_WORDS.has(word)) {
      if (word === 'Infinity' && this.out.endsWith('-')) {
        this.out = this.out.slice(0, -1);
      }
      this.note('literal', start);
      this.out += 'null';
    } else if (/^\s*:/.test(this.text.slice(this.index, this.index + 100))) {
      this.note('unquoted-key', start);
      this.out += `"${word}"`;
    } else {
      throw new CannotRepair();
    }
  }
}
