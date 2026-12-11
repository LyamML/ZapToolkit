import type { CodeEmitter, EmitterNaming, GeneratedFile } from './CodeEmitter';
import { guessValue, type ExampleValue } from './FieldValueGuesser';
import { safeJson } from './LiteralEscaper';
import type { Sample } from './Sample';
import { boundParameter, type ObjectShape, type TypeModel, type TypeRef } from './TypeModel';
import { splitNull } from './TypeWalk';

/** "Example JSON" options (spec 2.3, 2.7). */
export interface ExampleOptions {
  /** The class the example is of; empty for the model's main type. */
  readonly mainType: string;
  /** Items written in each list (0 to 5). */
  readonly arrayItems: number;
  /**
   * Optional fields that may also be `null`: written as `null`, or left out. Every other
   * field gets a value guessed from its name and type, optional or nullable alike.
   */
  readonly optionalFields: 'null' | 'omit';
  readonly indent: '2' | '4' | 'tab';
}

export const EXAMPLE_DEFAULTS: ExampleOptions = {
  mainType: '',
  arrayItems: 1,
  optionalFields: 'null',
  indent: '2',
};

/** Most items per list (spec § 4). */
export const MAX_EXAMPLE_ITEMS = 5;

/** A shape inside itself is written this many times, then left empty (spec 2.3, point 5). */
const MAX_REPEATS = 3;

/** Values written in all: a model of 500 classes nested deep cannot grow without end. */
const MAX_VALUES = 10_000;

const INDENTS = { '2': '  ', '4': '    ', tab: '\t' } as const;

/**
 * One example JSON of a model read from code (D-054 § 5): values guessed from the names of
 * the fields and their types, the first value of an enum, always the same for the same
 * input. Nothing is drawn at random, and no value comes from the code but enum values.
 */
export class ExampleEmitter implements CodeEmitter<ExampleOptions> {
  readonly language = 'json-example';
  readonly defaults = EXAMPLE_DEFAULTS;

  naming(): EmitterNaming {
    // The example writes no type name.
    return { reserved: new Set(), inference: {} };
  }

  emitFiles(model: TypeModel, options: ExampleOptions): readonly GeneratedFile[] {
    const main = model.shapes.find((shape) => shape.name === options.mainType);
    const root: TypeRef = main === undefined ? model.root : { kind: 'object', shape: main };
    const name = main?.name ?? model.rootName;
    const walk = new ExampleWalk(options);
    // The value the input gives for the whole example first (a schema's `examples`).
    const isMain =
      main === undefined || (model.root.kind === 'object' && model.root.shape === main);
    const given = isMain ? model.example : undefined;
    const value = given === undefined ? (walk.value(root, name) ?? null) : walk.given(given);
    const text = write(value, INDENTS[options.indent]);
    // Strings are escaped one by one (`put`): a tab of the indent stays a tab.
    return [{ name: `${name}.json`, content: `${text}\n` }];
  }
}

/**
 * The types given to the parameters of the generic being written (`T` is `User` inside
 * `Page<User>`), each with the bindings it was given in.
 */
type Bindings = ReadonlyMap<string, { readonly type: TypeRef; readonly bindings: Bindings }>;

const NO_BINDINGS: Bindings = new Map();

class ExampleWalk {
  private readonly open = new Map<ObjectShape, number>();
  private budget = MAX_VALUES;
  private readonly items: number;

  constructor(private readonly options: ExampleOptions) {
    this.items = Math.min(Math.max(Math.trunc(options.arrayItems), 0), MAX_EXAMPLE_ITEMS);
  }

  /** The value of a type; `undefined` for a shape already open too many times. */
  value(type: TypeRef, name: string, bindings: Bindings = NO_BINDINGS): ExampleValue | undefined {
    if (this.budget <= 0) return null;
    this.budget -= 1;
    const parameter = boundParameter(type);
    const bound = parameter === undefined ? undefined : bindings.get(parameter);
    if (bound !== undefined) return this.value(bound.type, name, bound.bindings);
    const guessed = guessValue(name, type);
    if (guessed !== undefined) return guessed;
    switch (type.kind) {
      case 'object': {
        const given = new Map<string, { type: TypeRef; bindings: Bindings }>();
        (type.shape.parameters ?? []).forEach((item, index) => {
          const argument = type.arguments?.[index];
          if (argument !== undefined) given.set(item, { type: argument, bindings });
        });
        return this.object(type.shape, given);
      }
      case 'array':
        return this.list(() => this.value(type.item, name, bindings));
      case 'map':
        return {
          entries: this.list(() => this.value(type.value, name, bindings)).map(
            (value, index) => [index === 0 ? 'key' : `key${String(index + 1)}`, value] as const,
          ),
        };
      case 'union': {
        const plain = splitNull(type).type;
        const member = plain.kind === 'union' ? plain.members[0] : plain;
        return member === undefined ? null : (this.value(member, name, bindings) ?? null);
      }
      default:
        // Unknown and null: nothing to guess.
        return null;
    }
  }

  /** A value the schema gives, as written: numbers keep their text, keys stay entries. */
  given(sample: Sample): ExampleValue {
    if (this.budget <= 0) return null;
    this.budget -= 1;
    switch (sample.kind) {
      case 'object':
        return {
          entries: sample.entries.map(({ key, value }) => [key, this.given(value)] as const),
        };
      case 'array':
        return sample.items.map((item) => this.given(item));
      case 'number':
        return { number: sample.raw };
      case 'null':
        return null;
      default:
        return sample.value;
    }
  }

  /** Items of a list, as many as asked, none past the repeat limit of a shape. */
  private list(item: () => ExampleValue | undefined): ExampleValue[] {
    const values: ExampleValue[] = [];
    for (let index = 0; index < this.items; index += 1) {
      const value = item();
      if (value === undefined) break;
      values.push(value);
    }
    return values;
  }

  private object(shape: ObjectShape, bindings: Bindings): ExampleValue | undefined {
    const depth = this.open.get(shape) ?? 0;
    if (depth >= MAX_REPEATS) return undefined;
    this.open.set(shape, depth + 1);
    const entries: (readonly [string, ExampleValue])[] = [];
    for (const field of shape.fields) {
      // A value for every field (spec 2.3): `null` or nothing only for a field that may be
      // both missing and `null`, as the option says. A shape past its repeat limit is
      // `null` (point 5), and so is a nullable field that would open its own shape again
      // (`parent` of an order): the example stays short.
      const { type, nullable } = splitNull(field.type);
      const omitted = field.optional && nullable && this.options.optionalFields === 'omit';
      if (field.example !== undefined && !omitted) {
        // The schema's own value first (spec 2.3, point 3).
        entries.push([field.key, this.given(field.example)]);
        continue;
      }
      if (field.optional && nullable) {
        if (this.options.optionalFields === 'null') entries.push([field.key, null]);
        continue;
      }
      if (nullable && type.kind === 'object' && (this.open.get(type.shape) ?? 0) > 0) {
        entries.push([field.key, null]);
        continue;
      }
      entries.push([field.key, this.value(type, field.key, bindings) ?? null]);
    }
    this.open.set(shape, depth);
    return { entries };
  }
}

/** JSON text of a value, numbers as they were written, with the indent asked for. */
function write(value: ExampleValue, indent: string): string {
  const lines: string[] = [];
  const put = (item: ExampleValue, depth: number, prefix: string, suffix: string): void => {
    const pad = indent.repeat(depth);
    if (item === null || typeof item === 'boolean' || typeof item === 'string') {
      lines.push(`${pad}${prefix}${safeJson(JSON.stringify(item))}${suffix}`);
      return;
    }
    if (isArray(item)) {
      if (item.length === 0) {
        lines.push(`${pad}${prefix}[]${suffix}`);
        return;
      }
      lines.push(`${pad}${prefix}[`);
      item.forEach((each, index) => {
        put(each, depth + 1, '', index < item.length - 1 ? ',' : '');
      });
      lines.push(`${pad}]${suffix}`);
      return;
    }
    if ('number' in item) {
      lines.push(`${pad}${prefix}${item.number}${suffix}`);
      return;
    }
    if (item.entries.length === 0) {
      lines.push(`${pad}${prefix}{}${suffix}`);
      return;
    }
    lines.push(`${pad}${prefix}{`);
    item.entries.forEach(([key, each], index) => {
      put(
        each,
        depth + 1,
        `${safeJson(JSON.stringify(key))}: `,
        index < item.entries.length - 1 ? ',' : '',
      );
    });
    lines.push(`${pad}}${suffix}`);
  };
  put(value, 0, '', '');
  return lines.join('\n');
}

function isArray(value: ExampleValue): value is readonly ExampleValue[] {
  return Array.isArray(value);
}
