import type { CodeEmitter, EmitterNaming, GeneratedFile } from './CodeEmitter';
import { quote } from './LiteralEscaper';
import { RESERVED_NAMES } from './NameResolver';
import type { ObjectShape, TypeModel, TypeRef } from './TypeModel';
import { typeNote } from './TypeNotes';
import { dependencyOrder, splitNull } from './TypeWalk';
import { propertyName } from './TypeScriptEmitter';

/** Zod options (spec 2.7). */
export interface ZodOptions {
  /** `export type X = z.infer<typeof XSchema>` after each schema. */
  readonly inferTypes: boolean;
  /** Dates checked as text, or turned into `Date` objects. */
  readonly dates: 'string' | 'coerce';
}

export const ZOD_DEFAULTS: ZodOptions = { inferTypes: true, dates: 'string' };

/**
 * Checks no narrower than the inference's own (TypeInferrer): a schema must accept the JSON
 * it was written from. Date-times may carry an offset; any 8-4-4-4-12 id is a `guid`, since
 * `uuid()` also asks for version bits the sample may not have.
 */
const STRING_CHECKS = {
  'date-time': 'z.string().datetime({ offset: true })',
  date: 'z.string().date()',
  email: 'z.string().email()',
  uri: 'z.string().url()',
  uuid: 'z.guid()',
} as const;

/**
 * Zod 4 schemas from a type model, each schema declared before the schemas that use it.
 * A shape that refers back to itself, or to a shape that refers to it, is reached through
 * a getter, which TypeScript types in strict mode where `z.lazy` would need an annotation.
 */
export class ZodEmitter implements CodeEmitter<ZodOptions> {
  readonly language = 'zod';
  readonly defaults = ZOD_DEFAULTS;

  naming(): EmitterNaming {
    return { reserved: RESERVED_NAMES.typescript, inference: {} };
  }

  emitFiles(model: TypeModel, options: ZodOptions): readonly GeneratedFile[] {
    const declared = new Set<ObjectShape>();
    const writer = new ZodWriter(options, declared);
    const blocks = ["import { z } from 'zod';\n"];
    for (const enumeration of model.enums) {
      const values = enumeration.values.map((value) => quote(value, 'typescript')).join(', ');
      blocks.push(writer.declaration(enumeration.name, `z.enum([${values}])`));
    }
    for (const shape of dependencyOrder(model.shapes).order) {
      const fields = shape.fields.map((field) => {
        const note = typeNote(field.type, false, true);
        const comment = note === undefined ? '' : ` // ${note}`;
        const { text, ahead } = writer.field(field.type);
        const schema = `${text}${field.optional ? '.optional()' : ''}`;
        const key = objectKey(field.key);
        // A schema declared further down is read when the field is, not before (Zod 4
        // getters): the types stay inferred, with no `any` (TS7022) in strict mode.
        return ahead
          ? `  get ${key}() {\n    return ${schema};\n  },${comment}`
          : `  ${key}: ${schema},${comment}`;
      });
      const body = fields.length > 0 ? `{\n${fields.join('\n')}\n}` : '{}';
      blocks.push(writer.declaration(shape.name, `z.object(${body})`));
      declared.add(shape);
    }
    if (model.root.kind !== 'object') {
      blocks.push(writer.declaration(model.rootName, writer.schema(model.root)));
    }
    return [{ name: `${model.rootName}.schema.ts`, content: blocks.join('\n') }];
  }
}

/**
 * The key of an object literal. `__proto__: …` (quoted or not) would set the prototype of
 * the object instead of a key: only the computed form writes a key of that name.
 */
function objectKey(key: string): string {
  return key === '__proto__' ? `[${quote(key, 'typescript')}]` : propertyName(key);
}

class ZodWriter {
  /** The schema being written names a shape not declared yet. */
  private ahead = false;

  constructor(
    private readonly options: ZodOptions,
    private readonly declared: ReadonlySet<ObjectShape>,
  ) {}

  /** The schema of a field, and whether it names a schema declared further down. */
  field(type: TypeRef): { readonly text: string; readonly ahead: boolean } {
    this.ahead = false;
    const text = this.schema(type);
    return { text, ahead: this.ahead };
  }

  declaration(name: string, schema: string): string {
    const lines = [`export const ${name}Schema = ${schema};`];
    if (this.options.inferTypes) lines.push(`export type ${name} = z.infer<typeof ${name}Schema>;`);
    return `${lines.join('\n')}\n`;
  }

  schema(type: TypeRef): string {
    const { type: plain, nullable } = splitNull(type);
    if (plain.kind === 'unknown' && nullable && type.kind === 'null') return 'z.null()';
    const text = this.plain(plain);
    return nullable && plain.kind !== 'unknown' ? `${text}.nullable()` : text;
  }

  private plain(type: TypeRef): string {
    switch (type.kind) {
      case 'string':
        if (type.format === undefined) return 'z.string()';
        if (this.options.dates === 'coerce' && type.format.startsWith('date')) {
          return 'z.coerce.date()';
        }
        return STRING_CHECKS[type.format];
      case 'integer':
        // `.int()` stops at 2^53: past 32 bits the sample may hold larger integers.
        return type.range === 'int64' || type.range === 'big' ? 'z.number()' : 'z.number().int()';
      case 'number':
        return 'z.number()';
      case 'boolean':
        return 'z.boolean()';
      case 'null':
        return 'z.null()';
      case 'object':
        if (!this.declared.has(type.shape)) this.ahead = true;
        return `${type.shape.name}Schema`;
      case 'enum':
        return `${type.enumeration.name}Schema`;
      case 'array':
        return `z.array(${this.schema(type.item)})`;
      case 'map':
        return `z.record(z.string(), ${this.schema(type.value)})`;
      case 'union':
        return `z.union([${type.members.map((member) => this.schema(member)).join(', ')}])`;
      default:
        return 'z.unknown()';
    }
  }
}
