import type { CodeEmitter, EmitterNaming, GeneratedFile } from './CodeEmitter';
import { safeJson } from './LiteralEscaper';
import { RESERVED_NAMES } from './NameResolver';
import type { ObjectShape, TypeModel, TypeRef } from './TypeModel';
import { dependencyOrder } from './TypeWalk';

export const SCHEMA_DRAFT_URL = 'https://json-schema.org/draft/2020-12/schema';

export interface JsonSchemaOptions {
  /** `required` lists the keys found in every object. */
  readonly required: boolean;
  /** `additionalProperties: false` on every object: no other key is allowed. */
  readonly closed: boolean;
}

export const JSON_SCHEMA_DEFAULTS: JsonSchemaOptions = { required: true, closed: false };

/** A JSON object built without a prototype: a key such as `__proto__` stays a key. */
type SchemaObject = Record<string, unknown>;

function object(): SchemaObject {
  return Object.create(null) as SchemaObject;
}

/**
 * A JSON Schema (draft 2020-12) of the model: `type`, `properties`, `required`, `items`,
 * `additionalProperties` for dictionaries, and `format` when every value has it (spec 2.5).
 * Objects are written in place, so the schema reads from top to bottom; a model whose
 * shapes refer to themselves (read from code, lot 2) puts every shape in `$defs` instead.
 * Hidden characters are escaped (no invisible or bidi character in the text); accents stay.
 */
export class JsonSchemaEmitter implements CodeEmitter<JsonSchemaOptions> {
  readonly language = 'json-schema';
  readonly defaults = JSON_SCHEMA_DEFAULTS;

  naming(): EmitterNaming {
    return { reserved: RESERVED_NAMES.typescript, inference: {} };
  }

  emitFiles(model: TypeModel, options: JsonSchemaOptions): readonly GeneratedFile[] {
    return [{ name: `${model.rootName}.schema.json`, content: this.emit(model, options) }];
  }

  /** The schema as one text, as the workshop shows it. */
  emit(model: TypeModel, options: JsonSchemaOptions = JSON_SCHEMA_DEFAULTS): string {
    const writer = new SchemaWriter(options, dependencyOrder(model.shapes).cyclic);
    const schema = object();
    schema['$schema'] = SCHEMA_DRAFT_URL;
    Object.assign(schema, writer.schemaOf(model.root));
    if (writer.byReference) {
      const defs = object();
      for (const shape of model.shapes) {
        defs[shape.name] = writer.shapeSchema(shape);
      }
      schema['$defs'] = defs;
    }
    return `${safeJson(JSON.stringify(schema, null, 2))}\n`;
  }
}

const PRIMITIVES = new Set(['string', 'integer', 'number', 'boolean', 'null']);

class SchemaWriter {
  constructor(
    private readonly options: JsonSchemaOptions,
    /** Shapes are referred to in `$defs` rather than written in place. */
    readonly byReference: boolean,
  ) {}

  schemaOf(type: TypeRef): SchemaObject {
    const schema = object();
    switch (type.kind) {
      case 'unknown':
        return schema;
      case 'string':
        schema['type'] = 'string';
        if (type.format !== undefined) schema['format'] = type.format;
        return schema;
      case 'array':
        schema['type'] = 'array';
        if (type.item.kind !== 'unknown') schema['items'] = this.schemaOf(type.item);
        return schema;
      case 'map':
        schema['type'] = 'object';
        schema['additionalProperties'] = this.schemaOf(type.value);
        return schema;
      case 'enum':
        schema['type'] = 'string';
        schema['enum'] = [...type.enumeration.values];
        return schema;
      case 'object':
        if (this.byReference) {
          schema['$ref'] = `#/$defs/${type.shape.name}`;
          return schema;
        }
        return this.shapeSchema(type.shape);
      case 'union':
        if (
          type.members.every(
            (member) => PRIMITIVES.has(member.kind) && !(member.kind === 'string' && member.format),
          )
        ) {
          schema['type'] = type.members.map((member) => member.kind);
        } else {
          schema['anyOf'] = type.members.map((member) => this.schemaOf(member));
        }
        return schema;
      default:
        schema['type'] = type.kind;
        return schema;
    }
  }

  shapeSchema(shape: ObjectShape): SchemaObject {
    const schema = object();
    schema['type'] = 'object';
    const properties = object();
    for (const field of shape.fields) {
      properties[field.key] = this.schemaOf(field.type);
    }
    schema['properties'] = properties;
    const required = shape.fields.filter((field) => !field.optional).map((field) => field.key);
    if (this.options.required && required.length > 0) schema['required'] = required;
    if (this.options.closed) schema['additionalProperties'] = false;
    return schema;
  }
}
