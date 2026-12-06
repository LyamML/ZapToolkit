import type { CodeEmitter } from './CodeEmitter';
import { isIdentifier } from './NameResolver';
import type { ObjectShape, TypeModel, TypeRef } from './TypeModel';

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

/** TypeScript declarations, one per shape, the root first (spec 2.4). */
export class TypeScriptEmitter implements CodeEmitter<TypeScriptOptions> {
  readonly language = 'typescript';

  emit(model: TypeModel, options: TypeScriptOptions): string {
    const prefix = options.exported ? 'export ' : '';
    const blocks: string[] = [];
    if (model.root.kind !== 'object') {
      blocks.push(`${prefix}type ${model.rootName} = ${typeText(model.root)};`);
    }
    for (const shape of model.shapes) {
      blocks.push(declaration(shape, prefix, options));
    }
    return `${blocks.join('\n\n')}\n`;
  }
}

function declaration(shape: ObjectShape, prefix: string, options: TypeScriptOptions): string {
  const lines = shape.fields.map((field) => {
    const name = isIdentifier(field.key) ? field.key : JSON.stringify(field.key);
    return `  ${options.readonly ? 'readonly ' : ''}${name}${field.optional ? '?' : ''}: ${typeText(field.type)};`;
  });
  const body = lines.length === 0 ? '{}' : `{\n${lines.join('\n')}\n}`;
  return options.declaration === 'interface'
    ? `${prefix}interface ${shape.name} ${body}`
    : `${prefix}type ${shape.name} = ${body};`;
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
      return 'unknown';
    case 'object':
      return type.shape.name;
    case 'array': {
      const item = typeText(type.item);
      return type.item.kind === 'union' ? `(${item})[]` : `${item}[]`;
    }
    case 'union':
      return type.members.map(typeText).join(' | ');
  }
}
