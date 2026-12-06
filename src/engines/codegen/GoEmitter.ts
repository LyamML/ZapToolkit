import type { CodeEmitter, EmitterNaming, GeneratedFile } from './CodeEmitter';
import { enumMembers } from './EnumNaming';
import { goJsonTag, quote } from './LiteralEscaper';
import { MemberNamer, packageSegments, RESERVED_MEMBERS, RESERVED_NAMES } from './NameResolver';
import type { EnumType, ObjectShape, TypeModel, TypeRef } from './TypeModel';
import { typeNote } from './TypeNotes';
import { cycleGroups, heldShape, splitNull } from './TypeWalk';

/** Go options (spec 2.7). */
export interface GoOptions {
  readonly packageName: string;
  /** `,omitempty` on the keys the sample does not always have. */
  readonly omitEmpty: boolean;
  /** A pointer for the values that may be `null`. */
  readonly pointers: boolean;
}

export const GO_DEFAULTS: GoOptions = { packageName: 'main', omitEmpty: true, pointers: true };

/** A struct field as gofmt lines it up: name, type, tag, then an optional comment. */
interface GoField {
  readonly name: string;
  readonly type: string;
  /** Empty for a key no json tag can hold. */
  readonly tag: string;
  readonly note: string | undefined;
}

/** The fixed comment of a field whose key cannot be a json tag (always in English). */
export const NO_GO_TAG = 'This key cannot be written as a Go json tag.';

/**
 * Go structs from a type model, with a `json` tag on every field and the columns lined up
 * as gofmt does, so that the code is ready to paste.
 */
export class GoEmitter implements CodeEmitter<GoOptions> {
  readonly language = 'go';
  readonly defaults = GO_DEFAULTS;

  naming(): EmitterNaming {
    return { reserved: RESERVED_NAMES.go, inference: {} };
  }

  emitFiles(model: TypeModel, options: GoOptions): readonly GeneratedFile[] {
    const writer = new GoWriter(options);
    const blocks: string[] = [];
    if (model.root.kind !== 'object') {
      blocks.push(`type ${model.rootName} ${writer.typeText(model.root, false)}\n`);
    }
    // A struct cannot hold itself by value: a field that closes such a loop is a pointer.
    const loops = cycleGroups(model.shapes, (shape) =>
      shape.fields.flatMap((field) => heldShape(field.type) ?? []),
    );
    const inLoop = (owner: ObjectShape, type: TypeRef): boolean => {
      const held = heldShape(type);
      return held !== undefined && loops.cyclic(owner) && loops.group(held) === loops.group(owner);
    };
    model.shapes.forEach((shape) => blocks.push(writer.struct(shape, inLoop)));
    model.enums.forEach((enumeration) => blocks.push(enumBlock(enumeration)));
    const name = model.rootName.replace(/(?<=[a-z0-9])([A-Z])/g, '_$1').toLowerCase();
    return [{ name: `${name}.go`, content: writer.file(blocks) }];
  }
}

/** A string type and its constants, lined up as gofmt does. */
function enumBlock(enumeration: EnumType): string {
  const names = enumMembers(enumeration.values, 'pascal').map(
    (member) => `${enumeration.name}${member}`,
  );
  const width = Math.max(...names.map((name) => name.length));
  const lines = enumeration.values.map(
    (value, index) =>
      `\t${(names[index] ?? '').padEnd(width)} ${enumeration.name} = ${quote(value, 'go')}`,
  );
  return `type ${enumeration.name} string\n\nconst (\n${lines.join('\n')}\n)\n`;
}

class GoWriter {
  private readonly imports = new Set<string>();

  constructor(private readonly options: GoOptions) {}

  file(blocks: readonly string[]): string {
    const segments = packageSegments(this.options.packageName, RESERVED_MEMBERS.go);
    const name = segments.length > 0 ? segments.join('').toLowerCase() : 'main';
    const head = [`package ${name}\n`];
    const imports = [...this.imports].sort().map((path) => `"${path}"`);
    if (imports.length === 1) head.push(`import ${imports[0] ?? ''}\n`);
    if (imports.length > 1)
      head.push(`import (\n${imports.map((path) => `\t${path}`).join('\n')}\n)\n`);
    return [...head, ...blocks].join('\n');
  }

  struct(shape: ObjectShape, inLoop: (owner: ObjectShape, type: TypeRef) => boolean): string {
    const namer = new MemberNamer('pascal', RESERVED_MEMBERS.go);
    const fields: GoField[] = shape.fields.map((field) => {
      const { type, nullable } = splitNull(field.type);
      const tag = goJsonTag(field.key, field.optional && this.options.omitEmpty);
      const notes = [tag === undefined ? NO_GO_TAG : undefined, typeNote(field.type)];
      const note = notes.filter((text) => text !== undefined).join(' ');
      const text = this.typeText(type, nullable);
      return {
        name: namer.name(field.key),
        type: inLoop(shape, field.type) && !text.startsWith('*') ? `*${text}` : text,
        tag: tag ?? '',
        note: note === '' ? undefined : note,
      };
    });
    if (fields.length === 0) return `type ${shape.name} struct{}\n`;
    return `type ${shape.name} struct {\n${aligned(fields).join('\n')}\n}\n`;
  }

  typeText(type: TypeRef, nullable: boolean): string {
    const pointer = nullable && this.options.pointers ? '*' : '';
    switch (type.kind) {
      case 'string':
        if (type.format === 'date-time') {
          this.imports.add('time');
          return `${pointer}time.Time`;
        }
        return `${pointer}string`;
      case 'integer':
        if (type.range === 'big') {
          this.imports.add('math/big');
          return '*big.Int';
        }
        return `${pointer}${type.range ?? 'int'}`;
      case 'number':
        // Go has no exact decimal type of its own: a BigDecimal is a float64 here.
        return `${pointer}${type.precision === 'single' ? 'float32' : 'float64'}`;
      case 'boolean':
        return `${pointer}bool`;
      case 'object':
        return `${pointer}${type.shape.name}`;
      case 'enum':
        return `${pointer}${type.enumeration.name}`;
      case 'array': {
        const item = splitNull(type.item);
        return `[]${this.typeText(item.type, item.nullable)}`;
      }
      case 'map': {
        const value = splitNull(type.value);
        return `map[string]${this.typeText(value.type, value.nullable)}`;
      }
      default:
        return 'any';
    }
  }
}

/**
 * The lines of a struct with gofmt's columns: names and types padded to the widest of the
 * struct, tags padded only within a run of lines that carry a comment after them.
 */
function aligned(fields: readonly GoField[]): string[] {
  const nameWidth = Math.max(...fields.map((field) => field.name.length));
  const typeWidth = Math.max(...fields.map((field) => field.type.length));
  const tagWidths = fields.map(() => 0);
  let start = 0;
  while (start < fields.length) {
    if (fields[start]?.note === undefined) {
      start += 1;
      continue;
    }
    let end = start;
    while (end < fields.length && fields[end]?.note !== undefined) end += 1;
    const width = Math.max(...fields.slice(start, end).map((field) => field.tag.length));
    for (let index = start; index < end; index += 1) tagWidths[index] = width;
    start = end;
  }
  return fields.map((field, index) => {
    const head = `\t${field.name.padEnd(nameWidth)} ${field.type.padEnd(typeWidth)}`;
    if (field.note === undefined) return `${head} ${field.tag}`;
    const tag = field.tag.padEnd(tagWidths[index] ?? 0);
    return `${head}${tag === '' ? '' : ` ${tag}`} // ${field.note}`;
  });
}
