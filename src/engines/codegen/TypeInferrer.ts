import { ZapError } from '../shared/ZapError';
import {
  clipped,
  itemName,
  NameRegistry,
  pascalCase,
  RESERVED_NAMES,
  singular,
  WINDOWS_DEVICE_NAMES,
} from './NameResolver';
import type { Sample } from './Sample';
import type {
  Field,
  IntegerRange,
  ObjectShape,
  StringFormat,
  TypeModel,
  TypeRef,
} from './TypeModel';

/** What the inference looks for ("Reading the JSON" of the type converter, spec 2.6). */
export interface InferenceOptions {
  /** Strings that are all ISO dates get the `date` or `date-time` format. */
  readonly dates: boolean;
  /** Objects whose keys are all ids, uuids or dates become dictionaries. */
  readonly dictionaries: boolean;
  /** Objects of the same structure share one shape. */
  readonly mergeSameShapes: boolean;
  /**
   * The items of a root array take the root name (`List<Root>`), for languages without
   * type aliases (Java, C#); otherwise they are `RootItem` and the root is an alias.
   */
  readonly rootItemTakesRootName: boolean;
  /** Type names are file names too (one file per class): no Windows device name. */
  readonly fileSafeNames: boolean;
  /** Most types a model may hold; past it, the inference stops (TypeLimitError). */
  readonly maxShapes: number;
  /** Most fields of all the types together. */
  readonly maxFields: number;
}

export const INFERENCE_DEFAULTS: InferenceOptions = {
  dates: true,
  dictionaries: true,
  mergeSameShapes: true,
  rootItemTakesRootName: false,
  fileSafeNames: false,
  maxShapes: Number.POSITIVE_INFINITY,
  maxFields: Number.POSITIVE_INFINITY,
};

export type TypeLimitCode = 'too-many-classes' | 'too-many-fields';

/**
 * A model past its limits, raised while the types are named, before any of them is built:
 * a crafted JSON cannot make the page build 100,000 classes first.
 */
export class TypeLimitError extends ZapError {
  declare readonly code: TypeLimitCode;

  constructor(
    code: TypeLimitCode,
    /** Types or fields counted when the limit was passed. */
    readonly count: number,
  ) {
    super(`Type inference: ${code}`, code);
  }
}

/** Types while they are being learnt: objects are still open to merging. */
type Draft =
  | { kind: 'string'; format: StringFormat | undefined }
  | { kind: 'integer'; range: IntegerRange | undefined }
  | { kind: 'number' }
  | { kind: 'boolean' }
  | { kind: 'null' }
  | { kind: 'unknown' }
  | { kind: 'array'; item: Draft }
  | { kind: 'map'; value: Draft }
  | { kind: 'object'; shape: ShapeDraft }
  | { kind: 'union'; members: Draft[] };

interface ShapeDraft {
  /** The name it would like: from its key, or the root name. */
  hint: string;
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

/**
 * The address check of Zod's `email()` (zod/v4 regexes, "practical email"): an address is
 * only an `email` if every target accepts it, so the Zod schema takes its own sample.
 */
const ZOD_EMAIL =
  /^(?:[A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

function isEmail(value: string): boolean {
  if (!ZOD_EMAIL.test(value)) return false;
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

const DATE_FORMATS: ReadonlySet<StringFormat> = new Set(['date', 'date-time']);

function formatOf(value: string, dates: boolean): StringFormat | undefined {
  return FORMATS.find(
    ([format, check]) => (dates || !DATE_FORMATS.has(format)) && check(value),
  )?.[0];
}

const INT32_MAX = 2n ** 31n - 1n;
const INT64_MAX = 2n ** 63n - 1n;

/** The size of an integer written in decimal digits (`-?\d+`). */
function rangeOf(raw: string): IntegerRange | undefined {
  // Past 20 digits the value is beyond 64 bits whatever it is: no need to read it.
  if (raw.replace('-', '').length > 20) return 'big';
  const value = BigInt(raw);
  // Two's complement: the negative side holds one more value.
  const magnitude = value < 0n ? -value - 1n : value;
  if (magnitude <= INT32_MAX) return undefined;
  return magnitude <= INT64_MAX ? 'int64' : 'big';
}

const RANGE_ORDER: readonly (IntegerRange | undefined)[] = [
  'int8',
  'int16',
  undefined,
  'int64',
  'big',
];

function widerRange(
  a: IntegerRange | undefined,
  b: IntegerRange | undefined,
): IntegerRange | undefined {
  return RANGE_ORDER.indexOf(a) >= RANGE_ORDER.indexOf(b) ? a : b;
}

/** The name asked for the root, or the same with a number when the language keeps it. */
function freeRootName(name: string, registry: NameRegistry): string {
  let free = name;
  for (let index = 2; !registry.isFree(free); index += 1) {
    free = `${name}${String(index)}`;
  }
  return free;
}

/** A key that is data rather than a name: a number, a uuid or an ISO date. */
function isDataKey(key: string): boolean {
  return (
    /^-?\d+$/.test(key) ||
    FORMATS.some(([format, check]) => (format === 'uuid' || DATE_FORMATS.has(format)) && check(key))
  );
}

/**
 * Learns types from a sample (spec 2.4, code-generation-analysis § 4): one shape per kind
 * of object, objects of one array merged (a key missing from one of them is optional),
 * `null` with another type becomes nullable, mixed arrays become unions. Shapes of the
 * same structure are one; two different shapes with one name get the parent's name first.
 */
export class TypeInferrer {
  private readonly options: InferenceOptions;

  /**
   * @param reserved names of the target language a shape must not take.
   * @param options what to look for; the defaults suit every language.
   */
  constructor(
    private readonly reserved: ReadonlySet<string> = RESERVED_NAMES.typescript,
    options: Partial<InferenceOptions> = {},
  ) {
    this.options = { ...INFERENCE_DEFAULTS, ...options };
  }

  infer(sample: Sample, rootName: string): TypeModel {
    const registry = new NameRegistry(
      this.reserved,
      this.options.fileSafeNames ? WINDOWS_DEVICE_NAMES : undefined,
    );
    const name = freeRootName(pascalCase(rootName, 'Root'), registry);
    const itemHint = this.options.rootItemTakesRootName ? name : clipped(`${name}Item`);
    let draft = this.read(sample, name, itemHint);
    if (this.options.dictionaries) {
      draft = toDictionaries(draft, new Map());
    }
    const namer = new ShapeNamer(registry, this.options);
    return namer.finish(draft, name);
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
            (merged, item) => merge(merged, this.read(item, itemHint, clipped(`${itemHint}Item`))),
            {
              kind: 'unknown',
            },
          ),
        };
      case 'string':
        return { kind: 'string', format: formatOf(sample.value, this.options.dates) };
      case 'number':
        return /^-?\d+$/.test(sample.raw)
          ? { kind: 'integer', range: rangeOf(sample.raw) }
          : { kind: 'number' };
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
  if (a.kind === 'integer' && b.kind === 'integer') {
    return { kind: 'integer', range: widerRange(a.range, b.range) };
  }
  return a.kind === b.kind ? a : { kind: 'number' };
}

/**
 * Objects whose keys are all data (`{"1": …, "2": …}`) become dictionaries of their merged
 * values, whose shape is named after the dictionary (`users` → `User`).
 */
function toDictionaries(draft: Draft, done: Map<ShapeDraft, Draft>): Draft {
  switch (draft.kind) {
    case 'array':
      return { kind: 'array', item: toDictionaries(draft.item, done) };
    case 'union':
      return {
        kind: 'union',
        members: draft.members.map((member) => toDictionaries(member, done)),
      };
    case 'object':
      return done.get(draft.shape) ?? dictionaryOrShape(draft, done);
    default:
      return draft;
  }
}

function dictionaryOrShape(draft: Draft & { kind: 'object' }, done: Map<ShapeDraft, Draft>): Draft {
  const shape = draft.shape;
  const keys = [...shape.fields.keys()];
  if (keys.length > 0 && keys.every(isDataKey)) {
    const value = [...shape.fields.values()].reduce<Draft>(
      (merged, field) => merge(merged, field.type),
      { kind: 'unknown' },
    );
    if (value.kind === 'object') {
      value.shape.hint = singular(shape.hint) ?? clipped(`${shape.hint}Value`);
    }
    const map: Draft = { kind: 'map', value: toDictionaries(value, done) };
    done.set(shape, map);
    return map;
  }
  done.set(shape, draft);
  for (const field of shape.fields.values()) {
    field.type = toDictionaries(field.type, done);
  }
  return draft;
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
  private readonly printing = new Set<ShapeDraft>();
  private readonly names = new Map<ShapeDraft, string>();
  /** Final shapes by structure: shapes of the same structure share one. */
  private readonly finals = new Map<string, ObjectShape>();
  /** Shapes kept apart: each gets a key of its own instead of its structure. */
  private readonly own = new Map<ShapeDraft, string>();

  private readonly mergeSameShapes: boolean;

  constructor(
    private readonly taken: NameRegistry,
    private readonly limits: Pick<InferenceOptions, 'mergeSameShapes' | 'maxShapes' | 'maxFields'>,
  ) {
    this.mergeSameShapes = limits.mergeSameShapes;
  }

  finish(root: Draft, rootName: string): TypeModel {
    this.visit(root, undefined);
    const byPrint = new Map<string, ShapeDraft>();
    if (root.kind !== 'object') {
      // The root is an alias (`type Root = RootItem[]`): no shape may take its name.
      this.taken.take(rootName);
    }
    let fields = 0;
    for (const { shape, parent } of this.order) {
      const print = this.keyOf(shape);
      const same = byPrint.get(print);
      if (same !== undefined) {
        this.names.set(shape, this.names.get(same) ?? shape.hint);
        continue;
      }
      byPrint.set(print, shape);
      fields += shape.fields.size;
      if (byPrint.size > this.limits.maxShapes) {
        throw new TypeLimitError('too-many-classes', byPrint.size);
      }
      if (fields > this.limits.maxFields) throw new TypeLimitError('too-many-fields', fields);
      const name =
        parent === undefined && shape.hint === rootName
          ? rootName
          : this.freeName(shape.hint, parent === undefined ? '' : (this.names.get(parent) ?? ''));
      this.taken.take(name);
      this.names.set(shape, name);
    }
    const rootType = this.build(root);
    const shapes = [...byPrint.values()].map((shape) => this.shapeFor(shape));
    return { root: rootType, shapes, enums: [], rootName };
  }

  /** The structure of a shape, or a key of its own when same shapes are kept apart. */
  private keyOf(shape: ShapeDraft): string {
    if (this.mergeSameShapes) return this.print(shape);
    let key = this.own.get(shape);
    if (key === undefined) {
      key = `#${String(this.own.size)}`;
      this.own.set(shape, key);
    }
    return key;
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
    } else if (draft.kind === 'map') {
      this.visit(draft.value, parent);
    } else if (draft.kind === 'union') {
      for (const member of draft.members) {
        this.visit(member, parent);
      }
    }
  }

  private freeName(hint: string, parentName: string): string {
    if (this.taken.isFree(hint)) return hint;
    const prefixed = clipped(`${parentName}${hint}`);
    if (this.taken.isFree(prefixed)) return prefixed;
    let suffix = 2;
    while (!this.taken.isFree(`${prefixed}${String(suffix)}`)) suffix += 1;
    return `${prefixed}${String(suffix)}`;
  }

  /** The structure of a shape, names left out. */
  private print(shape: ShapeDraft): string {
    const known = this.prints.get(shape);
    if (known !== undefined) return known;
    // Data is a tree, so a shape never holds itself here; should a draft ever do so, its
    // print names it by its depth instead of walking into it again (review of lot 1).
    if (this.printing.has(shape)) return `@${String(this.printing.size)}`;
    this.printing.add(shape);
    const fields = [...shape.fields].map(
      ([key, field]) =>
        `${JSON.stringify(key)}${field.count < shape.samples ? '?' : ''}:${this.typePrint(field.type)}`,
    );
    const print = `{${fields.join(',')}}`;
    this.printing.delete(shape);
    this.prints.set(shape, print);
    return print;
  }

  private typePrint(draft: Draft): string {
    switch (draft.kind) {
      case 'object':
        return this.print(draft.shape);
      case 'array':
        return `[${this.typePrint(draft.item)}]`;
      case 'map':
        return `{*:${this.typePrint(draft.value)}}`;
      case 'union':
        return draft.members.map((member) => this.typePrint(member)).join('|');
      case 'string':
        return `string:${draft.format ?? ''}`;
      case 'integer':
        return `integer:${draft.range ?? ''}`;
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
      case 'map':
        return { kind: 'map', value: this.build(draft.value) };
      case 'union':
        return { kind: 'union', members: draft.members.map((member) => this.build(member)) };
      case 'string':
        return draft.format === undefined
          ? { kind: 'string' }
          : { kind: 'string', format: draft.format };
      case 'integer':
        return draft.range === undefined
          ? { kind: 'integer' }
          : { kind: 'integer', range: draft.range };
      default:
        return { kind: draft.kind };
    }
  }

  /** One final object per structure: shapes of the same print share it. */
  private shapeFor(shape: ShapeDraft): ObjectShape {
    const print = this.keyOf(shape);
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
