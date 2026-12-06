import { itemName, NameRegistry, pascalCase, RESERVED_NAMES } from './NameResolver';
import type { Sample } from './Sample';
import type { Field, ObjectShape, StringFormat, TypeModel, TypeRef } from './TypeModel';

/** Types while they are being learnt: objects are still open to merging. */
type Draft =
  | { kind: 'string'; format: StringFormat | undefined }
  | { kind: 'integer' }
  | { kind: 'number' }
  | { kind: 'boolean' }
  | { kind: 'null' }
  | { kind: 'unknown' }
  | { kind: 'array'; item: Draft }
  | { kind: 'object'; shape: ShapeDraft }
  | { kind: 'union'; members: Draft[] };

interface ShapeDraft {
  /** The name it would like: from its key, or the root name. */
  readonly hint: string;
  /** How many objects were merged into it. */
  samples: number;
  /** A Map: keys of the data never become properties of a JavaScript object. */
  readonly fields: Map<string, { type: Draft; count: number }>;
}

/*
 * Formats are guessed strictly: a schema written from a document must accept that same
 * document, so each check is narrower than a validator's (real calendar dates, seconds
 * and a time zone, ASCII addresses only).
 */
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const last = month === 2 && leap ? 29 : (DAYS[month - 1] ?? 0);
  return day >= 1 && day <= last;
}

function isDateTime(value: string): boolean {
  const match =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:Z|[+-](\d{2}):(\d{2}))$/.exec(value);
  if (match === null) return false;
  // The offset groups are missing after `Z`.
  const [hour, minute, second, offsetHour, offsetMinute] = Array.from(
    match.slice(2),
    (part: string | undefined) => Number(part ?? 0),
  );
  return (
    isDate(match[1] ?? '') &&
    (hour ?? 99) <= 23 &&
    (minute ?? 99) <= 59 &&
    (second ?? 99) <= 59 &&
    (offsetHour ?? 99) <= 23 &&
    (offsetMinute ?? 99) <= 59
  );
}

const LABEL = '[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?';
const HOST = new RegExp(`^${LABEL}(?:[.]${LABEL})*$`);

function isEmail(value: string): boolean {
  const match = /^([A-Za-z0-9_%+-]+(?:\.[A-Za-z0-9_%+-]+)*)@(.+)$/.exec(value);
  const [name, host] = [match?.[1] ?? '', match?.[2] ?? ''];
  return (
    name.length >= 1 &&
    name.length <= 64 &&
    host.length <= 253 &&
    host.includes('.') &&
    HOST.test(host)
  );
}

function isUri(value: string): boolean {
  const match = /^https?:\/\/([^/?#:]+)(?::\d{1,5})?([/?#].*)?$/.exec(value);
  return (
    match !== null &&
    HOST.test(match[1] ?? '') &&
    /^(?:[/?](?:[A-Za-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9A-Fa-f]{2})*)?$/.test(match[2] ?? '')
  );
}

const FORMATS: readonly (readonly [StringFormat, (value: string) => boolean])[] = [
  ['date-time', isDateTime],
  ['date', isDate],
  ['email', isEmail],
  ['uri', isUri],
  [
    'uuid',
    (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
  ],
];

function formatOf(value: string): StringFormat | undefined {
  return FORMATS.find(([, check]) => check(value))?.[0];
}

/**
 * Learns types from a sample (spec 2.4, code-generation-analysis § 4): one shape per kind
 * of object, objects of one array merged (a key missing from one of them is optional),
 * `null` with another type becomes nullable, mixed arrays become unions. Shapes of the
 * same structure are one; two different shapes with one name get the parent's name first.
 */
export class TypeInferrer {
  /** @param reserved names of the target language a shape must not take. */
  constructor(private readonly reserved: ReadonlySet<string> = RESERVED_NAMES.typescript) {}

  infer(sample: Sample, rootName: string): TypeModel {
    const name = pascalCase(rootName, 'Root');
    const draft = this.read(sample, name, `${name}Item`);
    return new ShapeNamer(new NameRegistry(this.reserved)).finish(draft, name);
  }

  private read(sample: Sample, hint: string, itemHint: string): Draft {
    switch (sample.kind) {
      case 'object': {
        const shape: ShapeDraft = { hint, samples: 1, fields: new Map() };
        for (const { key, value } of sample.entries) {
          // A key written twice: the last value wins, as in JSON.parse.
          shape.fields.set(key, {
            type: this.read(value, pascalCase(key), itemName(key)),
            count: 1,
          });
        }
        return { kind: 'object', shape };
      }
      case 'array':
        return {
          kind: 'array',
          item: sample.items.reduce<Draft>(
            (merged, item) => merge(merged, this.read(item, itemHint, `${itemHint}Item`)),
            {
              kind: 'unknown',
            },
          ),
        };
      case 'string':
        return { kind: 'string', format: formatOf(sample.value) };
      case 'number':
        return /^-?\d+$/.test(sample.raw) ? { kind: 'integer' } : { kind: 'number' };
      case 'boolean':
        return { kind: 'boolean' };
      case 'null':
        return { kind: 'null' };
    }
  }
}

function merge(a: Draft, b: Draft): Draft {
  if (a.kind === 'unknown') return b;
  if (b.kind === 'unknown') return a;
  if (a.kind === 'union' || b.kind === 'union' || !compatible(a, b)) {
    return unionOf([...members(a), ...members(b)]);
  }
  if (a.kind === 'string' && b.kind === 'string') {
    return { kind: 'string', format: a.format === b.format ? a.format : undefined };
  }
  if (a.kind === 'object' && b.kind === 'object') {
    mergeShape(a.shape, b.shape);
    return a;
  }
  if (a.kind === 'array' && b.kind === 'array') {
    return { kind: 'array', item: merge(a.item, b.item) };
  }
  return a.kind === b.kind ? a : { kind: 'number' };
}

function compatible(a: Draft, b: Draft): boolean {
  const numeric = (draft: Draft) => draft.kind === 'integer' || draft.kind === 'number';
  return a.kind === b.kind || (numeric(a) && numeric(b));
}

function members(draft: Draft): Draft[] {
  return draft.kind === 'union' ? draft.members : [draft];
}

function unionOf(all: readonly Draft[]): Draft {
  const result: Draft[] = [];
  for (const draft of all) {
    const index = result.findIndex((other) => compatible(other, draft));
    if (index === -1) {
      result.push(draft);
    } else {
      result[index] = merge(result[index] ?? draft, draft);
    }
  }
  result.sort((a, b) => Number(a.kind === 'null') - Number(b.kind === 'null'));
  return result.length === 1
    ? (result[0] ?? { kind: 'unknown' })
    : { kind: 'union', members: result };
}

function mergeShape(into: ShapeDraft, from: ShapeDraft): void {
  into.samples += from.samples;
  for (const [key, field] of from.fields) {
    const existing = into.fields.get(key);
    if (existing === undefined) {
      into.fields.set(key, field);
    } else {
      existing.type = merge(existing.type, field.type);
      existing.count += field.count;
    }
  }
}

/** Names the shapes, merges those of the same structure and builds the final types. */
class ShapeNamer {
  private readonly order: { shape: ShapeDraft; parent: ShapeDraft | undefined }[] = [];
  private readonly prints = new Map<ShapeDraft, string>();
  private readonly names = new Map<ShapeDraft, string>();
  /** Final shapes by structure: shapes of the same structure share one. */
  private readonly finals = new Map<string, ObjectShape>();

  constructor(private readonly taken: NameRegistry) {}

  finish(root: Draft, rootName: string): TypeModel {
    this.visit(root, undefined);
    const byPrint = new Map<string, ShapeDraft>();
    if (root.kind !== 'object') {
      // The root is an alias (`type Root = RootItem[]`): no shape may take its name.
      this.taken.take(rootName);
    }
    for (const { shape, parent } of this.order) {
      const print = this.print(shape);
      const same = byPrint.get(print);
      if (same !== undefined) {
        this.names.set(shape, this.names.get(same) ?? shape.hint);
        continue;
      }
      byPrint.set(print, shape);
      const name =
        parent === undefined && shape.hint === rootName
          ? rootName
          : this.freeName(shape.hint, parent === undefined ? '' : (this.names.get(parent) ?? ''));
      this.taken.take(name);
      this.names.set(shape, name);
    }
    const rootType = this.build(root);
    const shapes = [...byPrint.values()].map((shape) => this.shapeFor(shape));
    return { root: rootType, shapes, rootName };
  }

  /** Pre-order: a parent is named before its children. */
  private visit(draft: Draft, parent: ShapeDraft | undefined): void {
    if (draft.kind === 'object') {
      this.order.push({ shape: draft.shape, parent });
      for (const field of draft.shape.fields.values()) {
        this.visit(field.type, draft.shape);
      }
    } else if (draft.kind === 'array') {
      this.visit(draft.item, parent);
    } else if (draft.kind === 'union') {
      for (const member of draft.members) {
        this.visit(member, parent);
      }
    }
  }

  private freeName(hint: string, parentName: string): string {
    if (this.taken.isFree(hint)) return hint;
    const prefixed = `${parentName}${hint}`;
    if (this.taken.isFree(prefixed)) return prefixed;
    let suffix = 2;
    while (!this.taken.isFree(`${prefixed}${String(suffix)}`)) suffix += 1;
    return `${prefixed}${String(suffix)}`;
  }

  /** The structure of a shape, names left out. */
  private print(shape: ShapeDraft): string {
    const known = this.prints.get(shape);
    if (known !== undefined) return known;
    const fields = [...shape.fields].map(
      ([key, field]) =>
        `${JSON.stringify(key)}${field.count < shape.samples ? '?' : ''}:${this.typePrint(field.type)}`,
    );
    const print = `{${fields.join(',')}}`;
    this.prints.set(shape, print);
    return print;
  }

  private typePrint(draft: Draft): string {
    switch (draft.kind) {
      case 'object':
        return this.print(draft.shape);
      case 'array':
        return `[${this.typePrint(draft.item)}]`;
      case 'union':
        return draft.members.map((member) => this.typePrint(member)).join('|');
      case 'string':
        return `string:${draft.format ?? ''}`;
      default:
        return draft.kind;
    }
  }

  private build(draft: Draft): TypeRef {
    switch (draft.kind) {
      case 'object':
        return { kind: 'object', shape: this.shapeFor(draft.shape) };
      case 'array':
        return { kind: 'array', item: this.build(draft.item) };
      case 'union':
        return { kind: 'union', members: draft.members.map((member) => this.build(member)) };
      case 'string':
        return draft.format === undefined
          ? { kind: 'string' }
          : { kind: 'string', format: draft.format };
      default:
        return { kind: draft.kind };
    }
  }

  /** One final object per structure: shapes of the same print share it. */
  private shapeFor(shape: ShapeDraft): ObjectShape {
    const print = this.print(shape);
    const known = this.finals.get(print);
    if (known !== undefined) {
      return known;
    }
    const fields: Field[] = [...shape.fields].map(([key, field]) => ({
      key,
      type: this.build(field.type),
      optional: field.count < shape.samples,
    }));
    const final: ObjectShape = { name: this.names.get(shape) ?? shape.hint, fields };
    this.finals.set(print, final);
    return final;
  }
}
