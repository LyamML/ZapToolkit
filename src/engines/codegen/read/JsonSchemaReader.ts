import { analyzeJson, nestingDepth } from '../../json/JsonParser';
import { itemName, pascalCase } from '../NameResolver';
import { memberOf, type Sample, type SampleObject } from '../Sample';
import { givenValue, pointerSegment, SchemaPointers } from '../SchemaPointer';
import type { IntegerRange, StringFormat, TypeModel, TypeRef } from '../TypeModel';
import { DeclarationModelBuilder, type MainType } from './DeclarationModelBuilder';
import {
  LossLog,
  SourceReadError,
  type Declaration,
  type DeclarationKind,
  type DeclarationReader,
  type FieldDeclaration,
  type ReadLoss,
  type SourceRead,
  type SourceReadLimits,
  type SourceReadOptions,
  type TypeExpr,
} from './Declarations';
import { UniqueNames } from './UniqueNames';

const type = (ref: TypeRef): TypeExpr => ({ kind: 'type', type: ref });
/** Nothing known of the value: `{}`, `true`. Compared by identity for an empty root. */
const ANY: TypeExpr = type({ kind: 'unknown', reason: { kind: 'any' } });
const UNSUPPORTED: TypeExpr = type({ kind: 'unknown', reason: { kind: 'unsupported' } });
const NULL: TypeExpr = type({ kind: 'null' });

/** The values of `type` (draft 2020-12, the same since draft 4). */
const TYPES = new Set(['string', 'integer', 'number', 'boolean', 'null', 'object', 'array']);

const FORMATS: ReadonlyMap<string, StringFormat> = new Map([
  ['date', 'date'],
  ['date-time', 'date-time'],
  ['uuid', 'uuid'],
  ['email', 'email'],
  ['uri', 'uri'],
]);

/** Keywords that change the type and that Zap does not read (spec E11): said, not used. */
const UNREAD = new Set([
  'if',
  'then',
  'else',
  'not',
  'patternProperties',
  'dependentSchemas',
  'dependencies',
  'unevaluatedProperties',
  'unevaluatedItems',
  '$dynamicRef',
  '$recursiveRef',
]);

/**
 * Keywords beside a `$ref` that would change its type: draft 2019-09 reads them together,
 * Zap follows the `$ref` alone and says them. Annotations (`description`, `title`) are not.
 */
const BESIDE_REF = [
  'type',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'prefixItems',
  'enum',
  'const',
  'oneOf',
  'anyOf',
  'allOf',
];

/** Keywords that make a root of `"type": "object"` more than a holder of definitions. */
const ROOT_SHAPE = [
  'properties',
  'items',
  'prefixItems',
  '$ref',
  'oneOf',
  'anyOf',
  'allOf',
  'enum',
  'const',
];

/** Places where definitions are kept, at the root: each one is a type of the input. */
const DEFINITIONS = ['$defs', 'definitions'] as const;

/** An unknown `type` is named in the message, cut to this length. */
const NAME_IN_MESSAGE = 40;

/** A `$ref` is named in the loss line, cut to this length. */
const REF_IN_LOSSES = 200;

/**
 * Nodes of the type trees together, counted as trees: past this, references that unfold
 * into each other (`A` is `B | B[]`, `B` is `C | C[]`…) would write gigabytes of code.
 */
const MAX_TYPE_NODES = 100_000;

const INT32 = 2n ** 31n;
const INT64 = 2n ** 63n;
/** A bound past any integer type: `1e400`. */
const BEYOND = 2n ** 64n;

/** A `$ref` followed this many times at most to find the example a definition gives. */
const MAX_EXAMPLE_HOPS = 8;

/**
 * Reads a JSON Schema (spec 2.4): `type`, `properties`, `required`, `items`, `enum`,
 * `const`, `format`, `oneOf` / `anyOf`, a typed `additionalProperties`, and `$ref` inside
 * the schema. Each node a `$ref` points at is a declaration of its own, read once and then
 * named: a schema that refers to itself gives a recursive class, never an endless walk.
 * `$ref` to another file is never loaded. The keywords it does not read are said in the
 * losses. Descriptions are not kept: no text of the schema goes into a comment (spec § 5).
 */
export class JsonSchemaReader implements DeclarationReader {
  read(text: string, options: SourceReadOptions, limits: SourceReadLimits): SourceRead {
    return new SchemaReading(text, limits, options.rootName).read();
  }
}

class SchemaReading {
  private readonly losses = new LossLog();
  private readonly declarations: Declaration[] = [];
  private readonly counts: Record<DeclarationKind, number> = {
    class: 0,
    record: 0,
    interface: 0,
    type: 0,
    enum: 0,
  };
  private readonly names = new UniqueNames();
  /**
   * The name a node is known by once read: its class or enum, or the key of the alias a
   * `$ref` to it gives (`#1`, never a name of the code: aliases are not written).
   */
  private readonly named = new Map<Sample, string>();
  /** The `$ref` each alias key stands for, to name it in the losses. */
  private readonly refs = new Map<string, string>();
  /** Nodes a `$ref` names, to be read once the node being read is done. */
  private readonly queue: { readonly node: Sample; readonly key: string; readonly hint: string }[] =
    [];
  /** Classes and enums declared. */
  private types = 0;
  private pointers = new SchemaPointers(NONE);

  constructor(
    private readonly text: string,
    private readonly limits: SourceReadLimits,
    private readonly rootName = 'Root',
  ) {}

  read(): SourceRead {
    if (nestingDepth(this.text) > this.limits.maxDepth) throw new SourceReadError('too-deep');
    const analysis = analyzeJson(this.text);
    if (analysis.status === 'empty') throw new SourceReadError('no-declaration');
    if (analysis.status === 'invalid') {
      throw new SourceReadError('invalid-json', { issue: analysis.issue });
    }
    const root = analysis.root;
    // `true` allows anything: no type to write.
    if (root.kind === 'boolean') throw new SourceReadError('no-declaration');
    if (root.kind !== 'object') throw new SourceReadError('invalid-schema');
    this.pointers = new SchemaPointers(root);
    // The schema's title first; the name asked on the page for a root without one.
    const rootName = pascalCase(
      textOf(memberOf(root, 'title')) ?? (this.rootName.trim() || 'Root'),
      'Root',
    );
    const main = definitionsOnly(root) ? ANY : this.typeOf(root, rootName, 0);
    // A file of definitions only: each one is a type, the main type is one of them.
    let first: { readonly key: string; readonly name: string } | undefined;
    for (const key of DEFINITIONS) {
      const definitions = memberOf(root, key);
      if (definitions?.kind !== 'object') continue;
      for (const { key: name, value } of definitions.entries) {
        const alias = this.declare(
          value,
          name,
          `#/${key}/${name.replace(/~/g, '~0').replace(/\//g, '~1')}`,
        );
        first ??= { key: alias, name };
      }
    }
    this.drain();
    const example = main === ANY ? undefined : this.exampleOf(root);
    const mainType: MainType | undefined =
      main !== ANY
        ? { type: main, name: rootName, ...(example === undefined ? {} : { example }) }
        : this.counts.class === 0 && first !== undefined
          ? // Definitions without a class (an enum, an alias): the first one is the main type.
            { type: { kind: 'named', name: first.key }, name: pascalCase(first.name, 'Type') }
          : undefined;
    const model = new DeclarationModelBuilder(this.losses, this.limits).build(
      this.declarations,
      mainType,
    );
    checkSize(model);
    if (this.counts.class + this.counts.enum === 0) this.counts.type = 1;
    return { model, losses: this.lossesSaid(), counts: { ...this.counts } };
  }

  /** The losses, an alias key replaced by the `$ref` it stands for. */
  private lossesSaid(): readonly ReadLoss[] {
    return this.losses.losses.map((loss) => {
      if (loss.kind !== 'unsupported') return loss;
      const ref = this.refs.get(loss.name);
      return ref === undefined ? loss : { kind: 'unsupported', name: ref };
    });
  }

  /**
   * Reads the nodes `$ref` named, each once, until none is left: each one is an alias of
   * its type, a class or an enum it declares, `null` or not (OpenAPI's `nullable`).
   */
  private drain(): void {
    // Walked by index: `shift()` would move the whole queue at each step.
    for (let index = 0; index < this.queue.length; index += 1) {
      const next = this.queue[index];
      if (next === undefined) break;
      const expression = this.typeOf(next.node, next.hint, 0, true);
      this.declarations.push({ kind: 'alias', name: next.key, type: expression });
    }
  }

  /** The name a `$ref` to a node gives: its class, or an alias read later. */
  private declare(node: Sample, hint: string, ref: string): string {
    const known = this.named.get(node);
    if (known !== undefined) return known;
    const key = `#${String(this.refs.size + 1)}`;
    this.named.set(node, key);
    this.refs.set(key, ref);
    this.queue.push({ node, key, hint });
    return key;
  }

  /**
   * The type of a schema. `declaration`: the node is read for the alias a `$ref` gave it,
   * its own name is that alias.
   */
  private typeOf(node: Sample, hint: string, depth: number, declaration = false): TypeExpr {
    if (depth > this.limits.maxDepth) throw new SourceReadError('too-deep');
    if (node.kind === 'boolean') return ANY;
    if (node.kind !== 'object') throw new SourceReadError('invalid-schema');
    if (!declaration) {
      const known = this.named.get(node);
      if (known !== undefined) return { kind: 'named', name: known };
    }
    for (const { key } of node.entries) {
      if (UNREAD.has(key)) this.losses.add({ kind: 'keyword', name: key });
    }
    const ref = memberOf(node, '$ref');
    if (ref?.kind === 'string') {
      for (const key of BESIDE_REF) {
        if (memberOf(node, key) !== undefined) this.losses.add({ kind: 'keyword', name: key });
      }
    }
    const plain =
      ref?.kind === 'string'
        ? this.reference(ref.value)
        : this.plainType(node, hint, depth, declaration);
    return flag(memberOf(node, 'nullable')) === true
      ? { kind: 'union', members: [plain, NULL] }
      : plain;
  }

  private reference(ref: string): TypeExpr {
    // Another file, an address or an anchor (`#node`): never looked up.
    if (ref !== '#' && !ref.startsWith('#/')) {
      this.losses.add({ kind: 'unfollowed-ref', name: ref.slice(0, REF_IN_LOSSES) });
      return UNSUPPORTED;
    }
    const target = this.pointers.resolve(ref);
    const last = ref.split('/').pop() ?? '';
    if (target === undefined) {
      this.losses.add({ kind: 'missing-ref', name: ref.slice(0, REF_IN_LOSSES) });
      return type({ kind: 'unknown', reason: { kind: 'missing', name: pascalCase(last, 'Type') } });
    }
    const hint = ref === '#' ? 'Root' : pointerSegment(last);
    return { kind: 'named', name: this.declare(target, hint, ref.slice(0, REF_IN_LOSSES)) };
  }

  private plainType(
    node: SampleObject,
    hint: string,
    depth: number,
    declaration: boolean,
  ): TypeExpr {
    const alternatives = this.alternatives(node, hint, depth);
    const types = typeList(node);
    if (alternatives !== undefined && !hasStructure(node)) {
      return types.includes('null')
        ? { kind: 'union', members: [alternatives, NULL] }
        : alternatives;
    }
    if (alternatives !== undefined) {
      // Properties or items beside them: the structure is kept, the alternatives said.
      for (const key of ['oneOf', 'anyOf']) {
        if (memberOf(node, key) !== undefined) this.losses.add({ kind: 'keyword', name: key });
      }
    }
    const allOf = memberOf(node, 'allOf');
    if (allOf?.kind === 'array' && types.length === 0 && !hasStructure(node)) {
      const [only] = allOf.items;
      if (allOf.items.length === 1 && only !== undefined) {
        return this.typeOf(only, hint, depth + 1);
      }
      this.losses.add({ kind: 'keyword', name: 'allOf' });
      if (memberOf(node, 'enum') === undefined && memberOf(node, 'const') === undefined) {
        return UNSUPPORTED;
      }
    } else if (allOf !== undefined) {
      this.losses.add({ kind: 'keyword', name: 'allOf' });
    }
    const values = valuesOf(node);
    if (values !== undefined) return this.fromValues(values, hint);
    const kinds = types.length > 0 ? types : implicitTypes(node);
    if (kinds.length === 0) return ANY;
    const members = kinds.map((kind) => this.typeOfKind(kind, node, hint, depth, declaration));
    const [only] = members;
    return members.length === 1 && only !== undefined ? only : { kind: 'union', members };
  }

  /** One more class or enum: each is a type written, within the limit of classes. */
  private countType(): void {
    this.types += 1;
    if (this.types > this.limits.maxClasses) {
      throw new SourceReadError('too-many-classes', { count: this.types });
    }
  }

  /** `oneOf` and `anyOf` together: the union of their members. */
  private alternatives(node: SampleObject, hint: string, depth: number): TypeExpr | undefined {
    const members: TypeExpr[] = [];
    let found = false;
    for (const key of ['oneOf', 'anyOf']) {
      const list = memberOf(node, key);
      if (list === undefined) continue;
      if (list.kind !== 'array') throw new SourceReadError('invalid-schema');
      found = true;
      for (const item of list.items) members.push(this.typeOf(item, hint, depth + 1));
    }
    if (!found) return undefined;
    const [only] = members;
    if (members.length === 1 && only !== undefined) return only;
    return members.length === 0 ? ANY : { kind: 'union', members };
  }

  /** `enum` or `const`: a string enumeration, or the types of the values. */
  private fromValues(values: readonly Sample[], hint: string): TypeExpr {
    const texts = values.filter((value) => value.kind === 'string');
    const nullable = values.some((value) => value.kind === 'null');
    const others = values.filter((value) => value.kind !== 'string' && value.kind !== 'null');
    // `["a", null]` is a nullable text, as `["a"]` is a text: `null` is no value of the enum.
    const isEnum = others.length === 0 && new Set(texts.map((value) => value.value)).size > 1;
    if (isEnum) {
      const name = this.names.give(pascalCase(hint, 'Type'));
      this.countType();
      const unique = [...new Set(texts.map((value) => value.value))];
      this.declarations.push({ kind: 'enum', name, values: unique });
      this.counts.enum += 1;
      const enumeration: TypeExpr = { kind: 'named', name };
      return nullable ? { kind: 'union', members: [enumeration, NULL] } : enumeration;
    }
    const members = valueKinds(values).map((kind) => type(kind));
    const [only] = members;
    return members.length === 1 && only !== undefined ? only : { kind: 'union', members };
  }

  private typeOfKind(
    kind: string,
    node: SampleObject,
    hint: string,
    depth: number,
    declaration: boolean,
  ): TypeExpr {
    switch (kind) {
      case 'string': {
        const format = FORMATS.get(textOf(memberOf(node, 'format')) ?? '');
        return type(format === undefined ? { kind: 'string' } : { kind: 'string', format });
      }
      case 'integer': {
        const range = integerRange(node);
        return type(range === undefined ? { kind: 'integer' } : { kind: 'integer', range });
      }
      case 'number':
        return type(
          textOf(memberOf(node, 'format')) === 'float'
            ? { kind: 'number', precision: 'single' }
            : { kind: 'number' },
        );
      case 'boolean':
        return type({ kind: 'boolean' });
      case 'null':
        return NULL;
      case 'object':
        return this.objectType(node, hint, depth, declaration);
      default:
        return this.arrayType(node, hint, depth);
    }
  }

  private objectType(
    node: SampleObject,
    hint: string,
    depth: number,
    declaration: boolean,
  ): TypeExpr {
    const properties = memberOf(node, 'properties');
    const additional = memberOf(node, 'additionalProperties');
    if (properties === undefined) {
      return additional?.kind === 'object'
        ? { kind: 'map', value: this.typeOf(additional, itemName(hint), depth + 1) }
        : { kind: 'map', value: ANY };
    }
    if (properties.kind !== 'object') throw new SourceReadError('invalid-schema');
    if (additional?.kind === 'object') {
      this.losses.add({ kind: 'keyword', name: 'additionalProperties' });
    }
    const title = textOf(memberOf(node, 'title'));
    const name = this.names.give(pascalCase(title ?? hint, 'Type'));
    this.countType();
    // Read for an alias, the node keeps the alias: it may add `null` to the class.
    if (!declaration) this.named.set(node, name);
    this.counts.class += 1;
    const required = new Set(
      (memberOf(node, 'required')?.kind === 'array'
        ? (memberOf(node, 'required') as { items: readonly Sample[] }).items
        : []
      ).flatMap((item) => (item.kind === 'string' ? [item.value] : [])),
    );
    const fields: FieldDeclaration[] = [];
    // Pushed first: the class comes before the classes of its fields.
    this.declarations.push({ kind: 'class', name, fields });
    for (const { key, value } of properties.entries) {
      const example = this.exampleOf(value);
      fields.push({
        key,
        type: this.typeOf(value, key, depth + 1),
        optional: !required.has(key),
        ...(example === undefined ? {} : { example }),
      });
    }
    return { kind: 'named', name };
  }

  private arrayType(node: SampleObject, hint: string, depth: number): TypeExpr {
    const items = memberOf(node, 'items');
    const prefix = memberOf(node, 'prefixItems');
    const tuple = prefix?.kind === 'array' ? prefix : items?.kind === 'array' ? items : undefined;
    const item = itemName(hint);
    if (tuple !== undefined) {
      // A tuple (`[x, y]`) is a list of what it may hold: most languages have no tuples.
      this.losses.add({ kind: 'keyword', name: tuple === prefix ? 'prefixItems' : 'items' });
      const members = tuple.items.map((each) => this.typeOf(each, item, depth + 1));
      if (items?.kind === 'object') members.push(this.typeOf(items, item, depth + 1));
      const [only] = members;
      return {
        kind: 'array',
        item:
          members.length === 0
            ? ANY
            : members.length === 1 && only !== undefined
              ? only
              : { kind: 'union', members },
      };
    }
    return {
      kind: 'array',
      item: items === undefined ? ANY : this.typeOf(items, item, depth + 1),
    };
  }

  /**
   * The value a schema gives (spec 2.3): `examples[0]`, `default`, `const`, the first
   * `enum` value, through a few `$ref`; for a list whose items give one, a list of that
   * item.
   */
  private exampleOf(node: Sample, hops = 0): Sample | undefined {
    let current: Sample | undefined = node;
    for (let hop = hops; hop < MAX_EXAMPLE_HOPS; hop += 1) {
      if (current?.kind !== 'object') return undefined;
      const given = givenValue(current);
      if (given !== undefined) return given;
      const ref = textOf(memberOf(current, '$ref'));
      if (ref === undefined) {
        const items = memberOf(current, 'items');
        const item = items === undefined ? undefined : this.exampleOf(items, hop + 1);
        return item === undefined ? undefined : { kind: 'array', items: [item] };
      }
      current = ref === '#' || ref.startsWith('#/') ? this.pointers.resolve(ref) : undefined;
    }
    return undefined;
  }
}

const NONE: Sample = { kind: 'null' };

function textOf(sample: Sample | undefined): string | undefined {
  return sample?.kind === 'string' ? sample.value : undefined;
}

function flag(sample: Sample | undefined): boolean | undefined {
  return sample?.kind === 'boolean' ? sample.value : undefined;
}

/**
 * A root of `"type": "object"` with definitions and nothing else that makes it a type
 * (no properties, no typed `additionalProperties`): a file of definitions, not a dictionary.
 */
function definitionsOnly(root: SampleObject): boolean {
  const hasDefinitions = DEFINITIONS.some((key) => {
    const definitions = memberOf(root, key);
    return definitions?.kind === 'object' && definitions.entries.length > 0;
  });
  if (!hasDefinitions) return false;
  if (ROOT_SHAPE.some((key) => memberOf(root, key) !== undefined)) return false;
  if (memberOf(root, 'additionalProperties')?.kind === 'object') return false;
  const given = memberOf(root, 'type');
  return given === undefined || (given.kind === 'string' && given.value === 'object');
}

/** The names of `type`, each checked: a name no schema has makes the schema invalid. */
function typeList(node: SampleObject): string[] {
  const given = memberOf(node, 'type');
  if (given === undefined) return [];
  const names =
    given.kind === 'string'
      ? [given.value]
      : given.kind === 'array'
        ? given.items.map((item) => {
            if (item.kind !== 'string') throw new SourceReadError('invalid-schema');
            return item.value;
          })
        : undefined;
  if (names === undefined) throw new SourceReadError('invalid-schema');
  for (const name of names) {
    if (!TYPES.has(name)) {
      throw new SourceReadError('invalid-schema', { name: name.slice(0, NAME_IN_MESSAGE) });
    }
  }
  return [...new Set(names)];
}

/** A schema without `type`: an object by its properties, an array by its items. */
function implicitTypes(node: SampleObject): string[] {
  if (memberOf(node, 'properties') !== undefined) return ['object'];
  if (memberOf(node, 'additionalProperties')?.kind === 'object') return ['object'];
  if (memberOf(node, 'items') !== undefined || memberOf(node, 'prefixItems') !== undefined) {
    return ['array'];
  }
  return [];
}

/** Properties or items beside `oneOf`: the structure wins, the alternatives are left. */
function hasStructure(node: SampleObject): boolean {
  return implicitTypes(node).length > 0;
}

/** The values of `enum`, or the one of `const`. */
function valuesOf(node: SampleObject): readonly Sample[] | undefined {
  const values = memberOf(node, 'enum');
  if (values?.kind === 'array' && values.items.length > 0) return values.items;
  const constant = memberOf(node, 'const');
  return constant === undefined ? undefined : [constant];
}

/** The types of values, each once, `null` last; integers inside decimals are decimals. */
function valueKinds(values: readonly Sample[]): TypeRef[] {
  const kinds = new Set<string>();
  for (const value of values) {
    kinds.add(
      value.kind === 'number' ? (/[.eE]/.test(value.raw) ? 'number' : 'integer') : value.kind,
    );
  }
  if (kinds.has('number')) kinds.delete('integer');
  const order = ['integer', 'number', 'string', 'boolean', 'array', 'object', 'null'];
  return order
    .filter((kind) => kinds.has(kind))
    .map((kind): TypeRef => {
      switch (kind) {
        case 'array':
          return { kind: 'array', item: { kind: 'unknown', reason: { kind: 'any' } } };
        case 'object':
          return { kind: 'map', value: { kind: 'unknown', reason: { kind: 'any' } } };
        default:
          return { kind } as TypeRef;
      }
    });
}

/**
 * How large an integer gets, from its format or its bounds: each bound compared, signed,
 * to the bounds of a 32-bit and a 64-bit integer (`maximum: 2147483647` is an int,
 * `exclusiveMaximum: 2147483648` too).
 */
function integerRange(node: SampleObject): IntegerRange | undefined {
  const lowest = bigger(
    bound(memberOf(node, 'minimum'), 'min', false),
    bound(memberOf(node, 'exclusiveMinimum'), 'min', true),
  );
  const highest = smaller(
    bound(memberOf(node, 'maximum'), 'max', false),
    bound(memberOf(node, 'exclusiveMaximum'), 'max', true),
  );
  const within = (size: bigint): boolean =>
    (lowest === undefined || lowest >= -size) && (highest === undefined || highest < size);
  if (!within(INT64)) return 'big';
  if (textOf(memberOf(node, 'format')) === 'int64' || !within(INT32)) return 'int64';
  return undefined;
}

/** The integer a bound allows at most (`max`) or at least (`min`), exact for any length. */
function bound(
  sample: Sample | undefined,
  side: 'min' | 'max',
  exclusive: boolean,
): bigint | undefined {
  if (sample?.kind !== 'number') return undefined;
  const step = side === 'max' ? -1n : 1n;
  if (/^-?\d+$/.test(sample.raw)) return BigInt(sample.raw) + (exclusive ? step : 0n);
  const value = Number(sample.raw);
  if (!Number.isFinite(value)) return value > 0 ? BEYOND : -BEYOND;
  // `2147483647.5` allows 2147483647 at most; exclusive, a whole bound is left out.
  const whole = side === 'max' ? Math.floor(value) : Math.ceil(value);
  return BigInt(whole) + (exclusive && whole === value ? step : 0n);
}

function bigger(a: bigint | undefined, b: bigint | undefined): bigint | undefined {
  return a === undefined ? b : b === undefined || a > b ? a : b;
}

function smaller(a: bigint | undefined, b: bigint | undefined): bigint | undefined {
  return a === undefined ? b : b === undefined || a < b ? a : b;
}

/**
 * The size of the model's types written out as trees, counted on the shared nodes once
 * each: a schema whose references unfold into each other is refused before any emitter
 * walks it.
 */
function checkSize(model: TypeModel): void {
  const sizes = new Map<TypeRef, number>();
  const size = (ref: TypeRef): number => {
    const known = sizes.get(ref);
    if (known !== undefined) return known;
    let total = 1;
    switch (ref.kind) {
      case 'array':
        total += size(ref.item);
        break;
      case 'map':
        total += size(ref.value);
        break;
      case 'union':
        for (const member of ref.members) total += size(member);
        break;
      default:
        break;
    }
    const capped = Math.min(total, MAX_TYPE_NODES + 1);
    sizes.set(ref, capped);
    return capped;
  };
  let total = size(model.root);
  for (const shape of model.shapes) {
    for (const field of shape.fields) {
      total += size(field.type);
      if (total > MAX_TYPE_NODES) throw new SourceReadError('too-complex');
    }
  }
  if (total > MAX_TYPE_NODES) throw new SourceReadError('too-complex');
}
