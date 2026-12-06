import type { CodeEmitter, EmitterNaming, GeneratedFile } from './CodeEmitter';
import { quote } from './LiteralEscaper';
import { isIdentifier, RESERVED_NAMES } from './NameResolver';
import {
  boundParameter,
  type EnumType,
  type ObjectShape,
  type TypeModel,
  type TypeRef,
} from './TypeModel';
import { readerNote } from './TypeNotes';
import { argumentList, parameterList } from './TypeWalk';

export interface TypeScriptOptions {
  /** `export interface Root { … }` or `export type Root = { … };`. */
  readonly declaration: 'interface' | 'type';
  readonly readonly: boolean;
  readonly exported: boolean;
}

export const TYPESCRIPT_DEFAULTS: TypeScriptOptions = {
  declaration: 'interface',
  readonly: false,
  exported: true,
};

/**
 * TypeScript declarations, one per shape, the root first (spec 2.4). Shared by the JSON
 * workshop and the type converter: the same JSON gives the same code in both.
 */
export class TypeScriptEmitter implements CodeEmitter<TypeScriptOptions> {
  readonly language = 'typescript';
  readonly defaults = TYPESCRIPT_DEFAULTS;

  naming(): EmitterNaming {
    return { reserved: RESERVED_NAMES.typescript, inference: {} };
  }

  emitFiles(model: TypeModel, options: TypeScriptOptions): readonly GeneratedFile[] {
    return [{ name: `${model.rootName}.ts`, content: this.emit(model, options) }];
  }

  /** The code as one text, as the workshop shows it. */
  emit(model: TypeModel, options: TypeScriptOptions): string {
    const prefix = options.exported ? 'export ' : '';
    const blocks: string[] = [];
    if (model.root.kind !== 'object') {
      blocks.push(`${prefix}type ${model.rootName} = ${typeText(model.root)};`);
    }
    for (const shape of model.shapes) {
      blocks.push(declaration(shape, prefix, options));
    }
    for (const enumeration of model.enums) {
      blocks.push(`${prefix}type ${enumeration.name} = ${enumText(enumeration)};`);
    }
    return `${blocks.join('\n\n')}\n`;
  }
}

/** A property name: as it is when it is an identifier, a quoted and escaped string if not. */
export function propertyName(key: string): string {
  return isIdentifier(key) ? key : quote(key, 'typescript');
}

function declaration(shape: ObjectShape, prefix: string, options: TypeScriptOptions): string {
  const lines = shape.fields.map((field) => {
    const name = propertyName(field.key);
    // Only a type the code read could not tell gets a note: a sample gives none (workshop).
    const note = readerNote(field.type, true);
    const line = `  ${options.readonly ? 'readonly ' : ''}${name}${field.optional ? '?' : ''}: ${typeText(field.type)};`;
    return note === undefined ? line : `  /** ${note} */\n${line}`;
  });
  const body = lines.length === 0 ? '{}' : `{\n${lines.join('\n')}\n}`;
  const name = `${shape.name}${parameterList(shape)}`;
  return options.declaration === 'interface'
    ? `${prefix}interface ${name} ${body}`
    : `${prefix}type ${name} = ${body};`;
}

function typeText(type: TypeRef): string {
  switch (type.kind) {
    case 'string':
      return 'string';
    case 'integer':
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    case 'null':
      return 'null';
    case 'unknown':
      return boundParameter(type) ?? 'unknown';
    case 'object':
      return `${type.shape.name}${argumentList(type.arguments, typeText)}`;
    case 'enum':
      return type.enumeration.name;
    case 'map':
      return `Record<string, ${typeText(type.value)}>`;
    case 'array': {
      const item = typeText(type.item);
      return type.item.kind === 'union' ? `(${item})[]` : `${item}[]`;
    }
    case 'union':
      return type.members.map(typeText).join(' | ');
  }
}

/** An enumeration as a union of string literals: `"PENDING" | "PAID"` (spec 2.2). */
function enumText(enumeration: EnumType): string {
  return enumeration.values.map((value) => quote(value, 'typescript')).join(' | ');
}
