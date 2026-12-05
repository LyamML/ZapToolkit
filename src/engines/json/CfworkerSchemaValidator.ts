import { Validator, type OutputUnit, type Schema } from '@cfworker/json-schema';

import { JSON_LIMITS } from './JsonLimits';
import { nodeAt, toPlainValue, type JsonNode } from './JsonNode';
import type { PathStep } from './JsonPaths';
import {
  SchemaError,
  type SchemaDraft,
  type SchemaIssue,
  type SchemaIssueParams,
  type SchemaReport,
  type SchemaValidator,
} from './SchemaValidator';

/** Keywords that only say "something below failed": the errors below say what. */
const WRAPPERS = new Set([
  'properties',
  'items',
  'prefixItems',
  'additionalItems',
  'additionalProperties',
  'patternProperties',
  'unevaluatedProperties',
  'unevaluatedItems',
  'propertyNames',
  'dependentSchemas',
  'dependencies',
  '$ref',
  '$recursiveRef',
  'allOf',
  'if',
]);

/** Keywords whose sub-errors would only confuse (one alternative among several). */
const ALTERNATIVES = new Set(['anyOf', 'oneOf', 'not']);

const LIMIT_KEYWORDS = new Set([
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'multipleOf',
  'minItems',
  'maxItems',
  'minProperties',
  'maxProperties',
  'minContains',
  'maxContains',
]);

/** The draft named by `$schema`. */
export function draftOf(schema: JsonNode): SchemaDraft | undefined {
  if (schema.kind !== 'object') {
    return undefined;
  }
  const declared = schema.entries.findLast((entry) => entry.key === '$schema')?.value;
  if (declared?.kind !== 'string') {
    return undefined;
  }
  const url = declared.value;
  if (url.includes('2020-12')) return '2020-12';
  if (url.includes('2019-09')) return '2019-09';
  if (url.includes('draft-07') || url.includes('draft-06')) return '7';
  if (url.includes('draft-04')) return '4';
  return undefined;
}

/** The first `$ref` that leaves the schema (an address or another file). */
export function externalRef(schema: JsonNode): string | undefined {
  if (schema.kind === 'array') {
    for (const item of schema.items) {
      const found = externalRef(item);
      if (found !== undefined) return found;
    }
  }
  if (schema.kind !== 'object') {
    return undefined;
  }
  for (const { key, value } of schema.entries) {
    if (
      (key === '$ref' || key === '$dynamicRef') &&
      value.kind === 'string' &&
      !value.value.startsWith('#')
    ) {
      return value.value;
    }
    const found = externalRef(value);
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * JSON Schema with `@cfworker/json-schema`, which interprets the schema (it was written for
 * a platform without `eval`). External references are refused before validation; a slow
 * `pattern` is stopped by the worker's 5 s limit.
 */
export class CfworkerSchemaValidator implements SchemaValidator {
  validate(instance: JsonNode, schema: JsonNode): SchemaReport {
    if (schema.kind !== 'object' && schema.kind !== 'boolean') {
      throw new SchemaError('schema-invalid', 'A schema is an object or a boolean');
    }
    const ref = externalRef(schema);
    if (ref !== undefined) {
      throw new SchemaError('external-ref', 'External references are never loaded', ref);
    }
    const declared = draftOf(schema);
    const draft = declared ?? '2020-12';
    const plainSchema = toPlainValue(schema) as Schema | boolean;
    let units: OutputUnit[];
    try {
      units = new Validator(plainSchema, draft, false).validate(toPlainValue(instance)).errors;
    } catch (error) {
      throw new SchemaError(
        'schema-invalid',
        error instanceof Error ? error.message : 'Invalid schema',
      );
    }
    const issues = keep(units).map((unit) => toIssue(unit, instance, plainSchema));
    return {
      valid: issues.length === 0,
      draft,
      draftFromSchema: declared !== undefined,
      issues: issues.slice(0, JSON_LIMITS.schemaErrors),
      total: issues.length,
    };
  }
}

/** The errors worth a line: no wrappers, nothing inside a failed alternative. */
function keep(units: readonly OutputUnit[]): OutputUnit[] {
  const kept: OutputUnit[] = [];
  const seen = new Set<string>();
  for (const unit of units) {
    if (WRAPPERS.has(unit.keyword)) continue;
    if (
      kept.some(
        (other) =>
          ALTERNATIVES.has(other.keyword) &&
          unit.keywordLocation.startsWith(`${other.keywordLocation}/`),
      )
    ) {
      continue;
    }
    const id = `${unit.keyword} ${unit.instanceLocation} ${unit.error}`;
    if (seen.has(id)) continue;
    seen.add(id);
    kept.push(unit);
  }
  return kept;
}

function decodePointer(pointer: string): string[] {
  const body = pointer.replace(/^#/, '');
  if (body === '') return [];
  return body
    .slice(1)
    .split('/')
    .map((part) => decodeURIComponent(part).replace(/~1/g, '/').replace(/~0/g, '~'));
}

/** Path in the document: steps into arrays become numbers. */
function instancePath(pointer: string, root: JsonNode): PathStep[] {
  const location: PathStep[] = [];
  let node: JsonNode | undefined = root;
  for (const part of decodePointer(pointer)) {
    const step: PathStep = node?.kind === 'array' ? Number(part) : part;
    location.push(step);
    node = node === undefined ? undefined : nodeAt(node, [step]);
  }
  return location;
}

function own(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null && Object.hasOwn(value, key)
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

/** The part of the schema a keyword location points to, `$ref` followed inside the schema. */
function schemaAt(pointer: string, root: unknown): unknown {
  let node = root;
  for (const part of decodePointer(pointer)) {
    if (part === '$ref') {
      const ref = own(node, '$ref');
      node = typeof ref === 'string' && ref.startsWith('#') ? schemaAt(ref, root) : undefined;
    } else {
      node = Array.isArray(node) ? node[Number(part)] : own(node, part);
    }
  }
  return node;
}

function typeOf(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
}

function written(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function toIssue(unit: OutputUnit, instance: JsonNode, schema: unknown): SchemaIssue {
  const location = instancePath(unit.instanceLocation, instance);
  const node = nodeAt(instance, location);
  const value = node === undefined ? undefined : toPlainValue(node);
  const rule = schemaAt(unit.keywordLocation, schema);
  let keyword = unit.keyword;
  let params: SchemaIssueParams = {};
  if (keyword === 'false') {
    keyword = 'additional';
    const key = location.at(-1);
    params = key === undefined ? {} : { key: String(key) };
  } else if (keyword === 'type') {
    params = { expected: (Array.isArray(rule) ? rule : [rule]).map(String), actual: typeOf(value) };
  } else if (keyword === 'enum') {
    params = { values: (Array.isArray(rule) ? rule : []).map(written), value: written(value) };
  } else if (keyword === 'const') {
    params = { values: [written(rule)], value: written(value) };
  } else if (keyword === 'required' || keyword === 'dependentRequired') {
    const key = /"(.*)"/.exec(unit.error)?.[1];
    params = key === undefined ? {} : { key };
  } else if (LIMIT_KEYWORDS.has(keyword) && typeof rule === 'number') {
    params = { limit: rule };
  } else if (keyword === 'pattern' && typeof rule === 'string') {
    params = { pattern: rule };
  } else if (keyword === 'format' && typeof rule === 'string') {
    params = { format: rule };
  }
  const parentOffset = nodeAt(instance, location.slice(0, -1))?.offset;
  const offset = node?.offset ?? parentOffset;
  return { keyword, location, params, ...(offset === undefined ? {} : { offset }) };
}
