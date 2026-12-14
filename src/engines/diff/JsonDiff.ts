import { JsonError } from '../json/JsonError';
import type { JsonNode } from '../json/JsonNode';
import { analyzeJson, type JsonIssue } from '../json/JsonParser';
import { shortPath, type PathStep } from '../json/JsonPaths';
import { commonRuns } from './Myers';

/** A value found on one side only, or on both but different. */
export interface JsonChange {
  readonly kind: 'added' | 'removed' | 'changed';
  /** Where it is, as JSONPath: `$.users[1].name`. Items added are numbered in the new document. */
  readonly path: string;
  /** The values, written as compact JSON and shortened past `MAX_PREVIEW` characters. */
  readonly old?: string;
  readonly new?: string;
}

/** Why a document is not compared. */
export type JsonFault =
  | { readonly code: 'syntax'; readonly issue: JsonIssue }
  | { readonly code: 'too-large' | 'too-deep' };

export type JsonDiff =
  /** One side or both have nothing yet. */
  | { readonly status: 'empty'; readonly old: boolean; readonly new: boolean }
  /** One side or both are not JSON; each fault is on its side. */
  | { readonly status: 'invalid'; readonly old?: JsonFault; readonly new?: JsonFault }
  | {
      readonly status: 'done';
      /** In the order of the documents, the first `MAX_JSON_CHANGES` only. */
      readonly changes: readonly JsonChange[];
      /** All of them counted. */
      readonly stats: {
        readonly added: number;
        readonly removed: number;
        readonly changed: number;
      };
    };

/** Changes listed at most: past them, they are only counted. */
export const MAX_JSON_CHANGES = 1000;

/** Characters of a value shown in a change. */
export const MAX_PREVIEW = 120;

type Reading =
  | { readonly kind: 'empty' }
  | { readonly kind: 'fault'; readonly fault: JsonFault }
  | { readonly kind: 'value'; readonly root: JsonNode };

function read(text: string): Reading {
  try {
    const analysis = analyzeJson(text);
    if (analysis.status === 'empty') return { kind: 'empty' };
    if (analysis.status === 'invalid') {
      return { kind: 'fault', fault: { code: 'syntax', issue: analysis.issue } };
    }
    return { kind: 'value', root: analysis.root };
  } catch (error) {
    if (error instanceof JsonError && (error.code === 'too-large' || error.code === 'too-deep')) {
      return { kind: 'fault', fault: { code: error.code } };
    }
    /* v8 ignore next 2 -- analyzeJson throws nothing else. */
    throw error;
  }
}

/**
 * Compares two JSON documents by their values, not their text: the order of keys, the
 * layout and the way numbers or strings are written do not count. Items of arrays are
 * matched as lines of a text are, so one item added does not change all the next ones.
 */
export class JsonDiffer {
  compare(oldText: string, newText: string): JsonDiff {
    const before = read(oldText);
    const after = read(newText);
    if (before.kind === 'fault' || after.kind === 'fault') {
      return {
        status: 'invalid',
        ...(before.kind === 'fault' ? { old: before.fault } : {}),
        ...(after.kind === 'fault' ? { new: after.fault } : {}),
      };
    }
    if (before.kind === 'empty' || after.kind === 'empty') {
      return { status: 'empty', old: before.kind === 'empty', new: after.kind === 'empty' };
    }
    const walk = new JsonWalk();
    walk.compare(before.root, after.root, []);
    return { status: 'done', changes: walk.changes, stats: walk.stats };
  }
}

/** One comparison: the changes found, in order, and the canonical text of each value. */
class JsonWalk {
  readonly changes: JsonChange[] = [];
  readonly stats = { added: 0, removed: 0, changed: 0 };
  readonly #canonical = new Map<JsonNode, string>();

  compare(old: JsonNode, next: JsonNode, path: readonly PathStep[]): void {
    if (this.canonical(old) === this.canonical(next)) return;
    if (old.kind === 'object' && next.kind === 'object') {
      const before = membersOf(old);
      const after = membersOf(next);
      for (const [key, value] of before) {
        const other = after.get(key);
        if (other === undefined) this.#add('removed', [...path, key], value, undefined);
        else this.compare(value, other, [...path, key]);
      }
      for (const [key, value] of after) {
        if (!before.has(key)) this.#add('added', [...path, key], undefined, value);
      }
      return;
    }
    if (old.kind === 'array' && next.kind === 'array') {
      this.#compareItems(old.items, next.items, path);
      return;
    }
    this.#add('changed', path, old, next);
  }

  /** Items matched by value, as lines of a text; the rest paired in order, or added or removed. */
  #compareItems(
    old: readonly JsonNode[],
    next: readonly JsonNode[],
    path: readonly PathStep[],
  ): void {
    const ids = new Map<string, number>();
    const idOf = (node: JsonNode): number => {
      const key = this.canonical(node);
      let id = ids.get(key);
      if (id === undefined) {
        id = ids.size;
        ids.set(key, id);
      }
      return id;
    };
    const runs = commonRuns(old.map(idOf), next.map(idOf));
    let i = 0;
    let j = 0;
    const gap = (oldEnd: number, newEnd: number): void => {
      for (; i < oldEnd && j < newEnd; i++, j++) {
        const [a, b] = [old[i], next[j]];
        if (a !== undefined && b !== undefined) this.compare(a, b, [...path, j]);
      }
      for (; i < oldEnd; i++) this.#add('removed', [...path, i], old[i], undefined);
      for (; j < newEnd; j++) this.#add('added', [...path, j], undefined, next[j]);
    };
    for (const run of runs) {
      gap(run.oldStart, run.newStart);
      i += run.length;
      j += run.length;
    }
    gap(old.length, next.length);
  }

  #add(
    kind: JsonChange['kind'],
    path: readonly PathStep[],
    old: JsonNode | undefined,
    next: JsonNode | undefined,
  ): void {
    this.stats[kind]++;
    if (this.changes.length >= MAX_JSON_CHANGES) return;
    this.changes.push({
      kind,
      path: shortPath(path),
      ...(old === undefined ? {} : { old: preview(old) }),
      ...(next === undefined ? {} : { new: preview(next) }),
    });
  }

  /** The value written one way only: keys sorted, numbers and strings decoded. */
  canonical(node: JsonNode): string {
    const known = this.#canonical.get(node);
    if (known !== undefined) return known;
    let text: string;
    switch (node.kind) {
      case 'object':
        text = `{${[...membersOf(node)]
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([key, value]) => `${JSON.stringify(key)}:${this.canonical(value)}`)
          .join(',')}}`;
        break;
      case 'array':
        text = `[${node.items.map((item) => this.canonical(item)).join(',')}]`;
        break;
      case 'string':
        text = JSON.stringify(node.value);
        break;
      case 'number':
        text = canonicalNumber(node.raw);
        break;
      case 'boolean':
        text = String(node.value);
        break;
      default:
        text = 'null';
    }
    this.#canonical.set(node, text);
    return text;
  }
}

/** The members of an object by key; a key written twice keeps its last value, as `JSON.parse`. */
function membersOf(node: Extract<JsonNode, { kind: 'object' }>): Map<string, JsonNode> {
  const members = new Map<string, JsonNode>();
  for (const member of node.entries) members.set(member.key, member.value);
  return members;
}

const NUMBER = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

/** A number as `digits` × 10^`exponent`, digits without zeros at either end: exact. */
export function canonicalNumber(raw: string): string {
  const match = NUMBER.exec(raw);
  /* v8 ignore next -- the parser lets only valid numbers through. */
  if (match === null) return raw;
  const [, sign = '', whole = '', fraction = '', exponent = '0'] = match;
  let digits = (whole + fraction).replace(/^0+/, '');
  if (digits === '') return '0';
  let power = Number(exponent) - fraction.length;
  const trimmed = digits.replace(/0+$/, '');
  power += digits.length - trimmed.length;
  digits = trimmed;
  return `${sign}${digits}e${String(power)}`;
}

/** The value as compact JSON, written as in its document, cut past `MAX_PREVIEW`. */
function preview(node: JsonNode): string {
  const out = new Preview();
  out.write(node);
  return out.text();
}

class Preview {
  #text = '';

  get full(): boolean {
    return this.#text.length > MAX_PREVIEW;
  }

  write(node: JsonNode): void {
    if (this.full) return;
    switch (node.kind) {
      case 'object':
        this.#text += '{';
        node.entries.forEach((member, index) => {
          if (index > 0) this.#text += ',';
          this.#text += `${member.keyRaw ?? JSON.stringify(member.key)}:`;
          this.write(member.value);
        });
        this.#text += '}';
        break;
      case 'array':
        this.#text += '[';
        node.items.forEach((item, index) => {
          if (index > 0) this.#text += ',';
          this.write(item);
        });
        this.#text += ']';
        break;
      case 'string':
        this.#text += node.raw;
        break;
      case 'number':
        this.#text += node.raw;
        break;
      case 'boolean':
        this.#text += String(node.value);
        break;
      default:
        this.#text += 'null';
    }
  }

  text(): string {
    return this.full ? `${this.#text.slice(0, MAX_PREVIEW)}…` : this.#text;
  }
}
