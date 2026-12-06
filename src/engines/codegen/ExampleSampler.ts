import { memberOf, type Sample } from './Sample';

export interface ExampleOptions {
  /** Only the required properties (default), or all of them. */
  readonly properties: 'required' | 'all';
  /** Items per array, unless `minItems` asks for more (or `maxItems` for fewer). */
  readonly arrayItems: number;
  /** Words of the page's language: Zap writes neutral values, not realistic ones (D-053 § 7). */
  readonly words: { readonly text: string; readonly email: string };
  /** Today, for `date` and `date-time`: the same example all day long. */
  readonly now: Date;
}

/** Stops recursive schemas (`$ref` to itself). */
const MAX_DEPTH = 10;

/** How big an example may grow: past this, it is cut and the workshop says so. */
export const EXAMPLE_LIMITS = {
  /** Values written in all. */
  nodes: 10_000,
  /** Items of one array, whatever `minItems` asks. */
  arrayItems: 100,
  /** Characters of one text, whatever `minLength` asks. */
  textLength: 1_000,
} as const;

export interface SampledExample {
  /** JSON text indented by two spaces. */
  readonly text: string;
  /** A limit of EXAMPLE_LIMITS cut it: it may not follow the schema. */
  readonly truncated: boolean;
}

type Plain = null | boolean | number | string | Plain[] | { [key: string]: Plain };

/** A JSON object without a prototype: a property named `__proto__` stays a property. */
function object(): Record<string, Plain> {
  return Object.create(null) as Record<string, Plain>;
}

/**
 * Builds an example from a JSON Schema, the same every time (spec 2.5): `examples[0]`,
 * `default`, `const` or the first `enum` value first, else a neutral value per type, with
 * `minLength`, bounds and `minItems` respected and internal `$ref` followed. The workshop
 * then checks the example against the schema and says what it could not respect.
 */
export class ExampleSampler {
  constructor(private readonly options: ExampleOptions) {}

  sample(schema: Sample): SampledExample {
    const walk = new Walk(schema, this.options);
    const value = walk.value(schema, 0);
    return { text: JSON.stringify(value, null, 2), truncated: walk.truncated };
  }
}

class Walk {
  /** Values still allowed (EXAMPLE_LIMITS.nodes). */
  private budget: number = EXAMPLE_LIMITS.nodes;
  truncated = false;

  constructor(
    private readonly root: Sample,
    private readonly options: ExampleOptions,
  ) {}

  value(schema: Sample, depth: number): Plain {
    if (schema.kind !== 'object' || depth > MAX_DEPTH) {
      return null;
    }
    if (this.budget <= 0) {
      this.truncated = true;
      return null;
    }
    this.budget -= 1;
    const ref = memberOf(schema, '$ref');
    if (ref?.kind === 'string') {
      const target = ref.value.startsWith('#') ? resolve(this.root, ref.value) : undefined;
      return target === undefined ? null : this.value(target, depth + 1);
    }
    const given = this.given(schema);
    if (given !== undefined) {
      return given;
    }
    const choice = firstOf(memberOf(schema, 'anyOf')) ?? firstOf(memberOf(schema, 'oneOf'));
    if (choice !== undefined) {
      return this.value(choice, depth + 1);
    }
    const all = memberOf(schema, 'allOf');
    if (all?.kind === 'array' && all.items.length > 0) {
      return this.allOf(all.items, depth);
    }
    return this.byType(schema, typeOf(schema), depth);
  }

  /** A value the schema writes itself. */
  private given(schema: Sample): Plain | undefined {
    const examples = memberOf(schema, 'examples');
    const example = examples?.kind === 'array' ? examples.items[0] : undefined;
    const enumeration = memberOf(schema, 'enum');
    const found =
      example ??
      memberOf(schema, 'default') ??
      memberOf(schema, 'const') ??
      (enumeration?.kind === 'array' ? enumeration.items[0] : undefined);
    return found === undefined ? undefined : plain(found);
  }

  private allOf(parts: readonly Sample[], depth: number): Plain {
    const values = parts.map((part) => this.value(part, depth + 1));
    const objects = values.filter((value): value is Record<string, Plain> => isPlainObject(value));
    if (objects.length !== values.length) {
      return values[0] ?? null;
    }
    const merged = object();
    for (const part of objects) {
      for (const key of Object.keys(part)) {
        merged[key] = part[key] ?? null;
      }
    }
    return merged;
  }

  private byType(schema: Sample, type: string, depth: number): Plain {
    switch (type) {
      case 'object':
        return this.object(schema, depth);
      case 'array':
        return this.array(schema, depth);
      case 'integer':
      case 'number':
        return numberFor(schema, type === 'integer');
      case 'boolean':
        return true;
      case 'null':
        return null;
      default:
        return this.string(schema);
    }
  }

  private object(schema: Sample, depth: number): Plain {
    const result = object();
    const properties = memberOf(schema, 'properties');
    const required = new Set(stringsOf(memberOf(schema, 'required')));
    const declared = properties?.kind === 'object' ? properties.entries : [];
    for (const { key, value } of declared) {
      if (this.options.properties === 'all' || required.has(key)) {
        result[key] = this.value(value, depth + 1);
      }
    }
    for (const key of required) {
      if (!(key in result)) {
        result[key] = this.options.words.text;
      }
    }
    return result;
  }

  private array(schema: Sample, depth: number): Plain {
    const min = numberOf(memberOf(schema, 'minItems')) ?? 0;
    const max = numberOf(memberOf(schema, 'maxItems')) ?? Infinity;
    const wanted = Math.min(Math.max(min, this.options.arrayItems), max);
    const count = Math.min(wanted, EXAMPLE_LIMITS.arrayItems);
    if (count < wanted) {
      this.truncated = true;
    }
    const items = memberOf(schema, 'items');
    const prefix = memberOf(schema, 'prefixItems') ?? (items?.kind === 'array' ? items : undefined);
    const tuple = prefix?.kind === 'array' ? prefix.items : [];
    const rest: Sample =
      items !== undefined && items.kind !== 'array' ? items : { kind: 'object', entries: [] };
    return Array.from({ length: count }, (_, index) => this.value(tuple[index] ?? rest, depth + 1));
  }

  private string(schema: Sample): string {
    const format = memberOf(schema, 'format');
    const day = this.options.now.toISOString().slice(0, 10);
    const formats: Record<string, string> = {
      'date-time': `${day}T00:00:00Z`,
      date: day,
      time: '00:00:00Z',
      email: this.options.words.email,
      uri: 'https://example.com',
      url: 'https://example.com',
      iri: 'https://example.com',
      hostname: 'example.com',
      ipv4: '192.0.2.1',
      ipv6: '2001:db8::1',
      uuid: '00000000-0000-4000-8000-000000000000',
    };
    const fixed =
      format?.kind === 'string' && Object.hasOwn(formats, format.value)
        ? formats[format.value]
        : undefined;
    if (fixed !== undefined) {
      return fixed;
    }
    const word = this.options.words.text;
    const wanted = numberOf(memberOf(schema, 'minLength')) ?? 0;
    const min = Math.min(wanted, EXAMPLE_LIMITS.textLength);
    if (min < wanted) {
      this.truncated = true;
    }
    const letters = Math.max(1, Array.from(word).length);
    const text = word.repeat(Math.max(1, Math.ceil(min / letters)));
    const max = numberOf(memberOf(schema, 'maxLength'));
    return max === undefined
      ? text
      : Array.from(text)
          .slice(0, Math.max(0, Math.max(min, max)))
          .join('');
  }
}

/** The type a schema asks for, guessed from its keywords when `type` is missing. */
function typeOf(schema: Sample): string {
  const type = memberOf(schema, 'type');
  if (type?.kind === 'string') {
    return type.value;
  }
  if (type?.kind === 'array') {
    const names = stringsOf(type);
    return names.find((name) => name !== 'null') ?? names[0] ?? 'string';
  }
  if (memberOf(schema, 'properties') !== undefined || memberOf(schema, 'required') !== undefined)
    return 'object';
  if (memberOf(schema, 'items') !== undefined || memberOf(schema, 'prefixItems') !== undefined)
    return 'array';
  if (
    ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf'].some((key) =>
      memberOf(schema, key),
    )
  ) {
    return 'number';
  }
  return 'string';
}

function numberFor(schema: Sample, integer: boolean): number {
  const exclusiveMin = numberOf(memberOf(schema, 'exclusiveMinimum'));
  const exclusiveMax = numberOf(memberOf(schema, 'exclusiveMaximum'));
  const min =
    numberOf(memberOf(schema, 'minimum')) ??
    (exclusiveMin === undefined ? undefined : exclusiveMin + 1);
  const max =
    numberOf(memberOf(schema, 'maximum')) ??
    (exclusiveMax === undefined ? undefined : exclusiveMax - 1);
  let value = 0;
  if (min !== undefined && value < min) value = integer ? Math.ceil(min) : min;
  if (max !== undefined && value > max) value = integer ? Math.floor(max) : max;
  const step = numberOf(memberOf(schema, 'multipleOf'));
  if (step !== undefined && step > 0) value = Math.ceil(value / step) * step;
  return value;
}

function numberOf(sample: Sample | undefined): number | undefined {
  return sample?.kind === 'number' ? Number(sample.raw) : undefined;
}

function stringsOf(sample: Sample | undefined): string[] {
  return sample?.kind === 'array'
    ? sample.items.flatMap((item) => (item.kind === 'string' ? [item.value] : []))
    : [];
}

function firstOf(sample: Sample | undefined): Sample | undefined {
  return sample?.kind === 'array' ? sample.items[0] : undefined;
}

function isPlainObject(value: Plain): value is Record<string, Plain> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A JSON Pointer inside the schema (`#/$defs/tool`). */
function resolve(root: Sample, pointer: string): Sample | undefined {
  const parts = pointer
    .replace(/^#\/?/, '')
    .split('/')
    .filter((part) => part !== '')
    .map((part) => decoded(part).replace(/~1/g, '/').replace(/~0/g, '~'));
  let node: Sample | undefined = root;
  for (const part of parts) {
    node =
      node?.kind === 'array'
        ? node.items[Number(part)]
        : node === undefined
          ? undefined
          : memberOf(node, part);
  }
  return node;
}

/** `%ZZ` is not an escape: kept as written, so the pointer finds nothing. */
function decoded(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

/** A sample turned into a value, objects without a prototype. */
function plain(sample: Sample): Plain {
  switch (sample.kind) {
    case 'object': {
      const result = object();
      for (const { key, value } of sample.entries) {
        result[key] = plain(value);
      }
      return result;
    }
    case 'array':
      return sample.items.map(plain);
    case 'number':
      return Number(sample.raw);
    case 'null':
      return null;
    default:
      return sample.value;
  }
}
