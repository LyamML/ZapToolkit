import { NameRegistry, pascalCase, WINDOWS_DEVICE_NAMES } from './NameResolver';
import type { EnumType, Field, ObjectShape, TypeModel, TypeRef } from './TypeModel';

/** A name every target accepts as written: ASCII letters, digits and `_`. */
const PLAIN_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** "Field names" for a model read from code (spec A8): the JSON's, or the code's own. */
export type FieldNames = 'json' | 'source';

export interface ModelNamingOptions {
  /** Type names are file names too (one file per class): no Windows device name. */
  readonly fileSafeNames: boolean;
  readonly fieldNames: FieldNames;
}

/**
 * Gives a model read from code the names the target language accepts: a class `Node` read
 * from Java is `Node2` in TypeScript, whose `Node` is the DOM's; a class `Con` is `Con2`
 * when each class is a file. With "those of the Java", the keys are the fields' own names.
 * The data's inference names its shapes itself; this is for the readers of code only.
 * Shapes may refer to themselves: each one is made before any field is copied.
 */
export function nameModel(
  model: TypeModel,
  reserved: ReadonlySet<string>,
  options: ModelNamingOptions,
): TypeModel {
  const registry = new NameRegistry(
    reserved,
    options.fileSafeNames ? WINDOWS_DEVICE_NAMES : undefined,
  );
  const free = (written: string): string => {
    // `Foo$Bar` or `données` read from code: an identifier of every target first.
    const name = PLAIN_NAME.test(written) ? written : pascalCase(written, 'Type');
    let candidate = name;
    for (let suffix = 2; !registry.isFree(candidate); suffix += 1) {
      candidate = `${name}${String(suffix)}`;
    }
    registry.take(candidate);
    return candidate;
  };
  const shapes = new Map<ObjectShape, ObjectShape & { fields: Field[] }>();
  for (const shape of model.shapes) {
    const name = free(shape.name);
    shapes.set(
      shape,
      shape.parameters === undefined
        ? { name, fields: [] }
        : { name, fields: [], parameters: shape.parameters },
    );
  }
  const enums = new Map<EnumType, EnumType>();
  for (const enumeration of model.enums) {
    enums.set(enumeration, { name: free(enumeration.name), values: enumeration.values });
  }
  const copy = (type: TypeRef): TypeRef => {
    switch (type.kind) {
      case 'object': {
        const shape = shapes.get(type.shape) ?? type.shape;
        return type.arguments === undefined
          ? { kind: 'object', shape }
          : { kind: 'object', shape, arguments: type.arguments.map(copy) };
      }
      case 'enum':
        return { kind: 'enum', enumeration: enums.get(type.enumeration) ?? type.enumeration };
      case 'array':
        return { kind: 'array', item: copy(type.item) };
      case 'map':
        return { kind: 'map', value: copy(type.value) };
      case 'union':
        return { ...type, members: type.members.map(copy) };
      default:
        return type;
    }
  };
  for (const [shape, renamed] of shapes) {
    for (const field of shape.fields) {
      const type = copy(field.type);
      if (options.fieldNames === 'source') {
        renamed.fields.push({
          key: field.sourceName ?? field.key,
          type,
          optional: field.optional,
          ...(field.example === undefined ? {} : { example: field.example }),
        });
      } else {
        renamed.fields.push({ ...field, type });
      }
    }
  }
  const root = copy(model.root);
  return {
    root,
    shapes: [...shapes.values()],
    enums: [...enums.values()],
    rootName: root.kind === 'object' ? root.shape.name : free(model.rootName),
    ...(model.example === undefined ? {} : { example: model.example }),
  };
}
