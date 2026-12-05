import type { CodeEmitter } from './CodeEmitter';
import type { TypeModel, TypeRef } from './TypeModel';

export const SCHEMA_DRAFT_URL = 'https://json-schema.org/draft/2020-12/schema';

/** A JSON object built without a prototype: a key such as `__proto__` stays a key. */
type SchemaObject = Record<string, unknown>;

function object(): SchemaObject {
  return Object.create(null) as SchemaObject;
}

/**
 * A JSON Schema (draft 2020-12) of the sample: `type`, `properties`, `required` (keys present
 * in every object), `items`, and `format` when every value has it (spec 2.5). Nested objects
 * are written in place, so the schema reads from top to bottom.
 */
export class JsonSchemaEmitter implements CodeEmitter<Record<string, never>> {
  readonly language = 'json-schema';

  emit(model: TypeModel): string {
    const schema = object();
    schema['$schema'] = SCHEMA_DRAFT_URL;
    Object.assign(schema, schemaOf(model.root));
    return `${JSON.stringify(schema, null, 2)}\n`;
  }
}

const PRIMITIVES = new Set(['string', 'integer', 'number', 'boolean', 'null']);

function schemaOf(type: TypeRef): SchemaObject {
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
      if (type.item.kind !== 'unknown') schema['items'] = schemaOf(type.item);
      return schema;
    case 'object': {
      schema['type'] = 'object';
      const properties = object();
      for (const field of type.shape.fields) {
        properties[field.key] = schemaOf(field.type);
      }
      schema['properties'] = properties;
      const required = type.shape.fields
        .filter((field) => !field.optional)
        .map((field) => field.key);
      if (required.length > 0) schema['required'] = required;
      return schema;
    }
    case 'union':
      if (
        type.members.every(
          (member) => PRIMITIVES.has(member.kind) && !(member.kind === 'string' && member.format),
        )
      ) {
        schema['type'] = type.members.map((member) => member.kind);
      } else {
        schema['anyOf'] = type.members.map(schemaOf);
      }
      return schema;
    default:
      schema['type'] = type.kind;
      return schema;
  }
}
