import type { CodeEmitter, EmitterNaming, GeneratedFile } from './CodeEmitter';
import { enumMembers } from './EnumNaming';
import { quote } from './LiteralEscaper';
import { MemberNamer, packageSegments, RESERVED_MEMBERS, RESERVED_NAMES } from './NameResolver';
import {
  boundParameter,
  type EnumType,
  type ObjectShape,
  type TypeModel,
  type TypeRef,
} from './TypeModel';
import { hasBigInteger, joinNotes, typeNote } from './TypeNotes';
import { argumentList, parameterList, splitNull } from './TypeWalk';

/** C# options (spec 2.7). */
export interface CSharpOptions {
  readonly kind: 'class' | 'record';
  readonly serializer: 'system-text-json' | 'newtonsoft' | 'none';
  /** `{ get; set; }` or `{ get; init; }`. */
  readonly setter: 'set' | 'init';
  /** Nullable reference types: `string?` for what may be missing, `required` for the rest. */
  readonly nullable: boolean;
  /** All the classes in one file, or one file per class (a ZIP). */
  readonly files: 'single' | 'separate';
  readonly namespace: string;
}

export const CSHARP_DEFAULTS: CSharpOptions = {
  kind: 'class',
  serializer: 'system-text-json',
  setter: 'set',
  nullable: true,
  files: 'single',
  namespace: '',
};

const INDENT = '    ';

/** Fixed note: System.Text.Json reads no BigInteger without a converter (in English). */
const BIG_NOTE = 'BigInteger needs a JsonConverter with System.Text.Json.';

const VALUE_TYPES: ReadonlySet<string> = new Set([
  'sbyte',
  'short',
  'int',
  'long',
  'float',
  'double',
  'decimal',
  'bool',
  'BigInteger',
  'DateOnly',
  'DateTimeOffset',
]);

/** The C# type of each integer size; `int` when the size is not given. Java's byte is signed. */
const INTEGERS = { int8: 'sbyte', int16: 'short', int64: 'long' } as const;

/**
 * C# classes or records from a type model, with System.Text.Json or Newtonsoft names when
 * a key is not the property's name, in one file or one file per class.
 */
export class CSharpEmitter implements CodeEmitter<CSharpOptions> {
  readonly language = 'csharp';
  readonly defaults = CSHARP_DEFAULTS;

  naming(): EmitterNaming {
    return {
      reserved: RESERVED_NAMES.csharp,
      inference: { rootItemTakesRootName: true, fileSafeNames: true },
    };
  }

  emitFiles(model: TypeModel, options: CSharpOptions): readonly GeneratedFile[] {
    const namespace = packageSegments(options.namespace, RESERVED_MEMBERS.csharp).join('.');
    if (model.shapes.length === 0 && model.enums.length === 0) {
      const file = new CSharpFile(options, namespace);
      return [{ name: `${model.rootName}.cs`, content: file.text([NO_CLASS]) }];
    }
    const enums = new Set(model.enums.map((enumeration) => enumeration.name));
    if (options.files === 'separate') {
      const classes = model.shapes.map((shape) => {
        const file = new CSharpFile(options, namespace, enums);
        return { name: `${shape.name}.cs`, content: file.text([file.type(shape)]) };
      });
      const enumFiles = model.enums.map((enumeration) => {
        const file = new CSharpFile(options, namespace, enums);
        return { name: `${enumeration.name}.cs`, content: file.text([file.enumType(enumeration)]) };
      });
      return [...classes, ...enumFiles];
    }
    const file = new CSharpFile(options, namespace, enums);
    const blocks = [
      ...model.shapes.map((shape) => file.type(shape)),
      ...model.enums.map((enumeration) => file.enumType(enumeration)),
    ];
    return [{ name: `${model.rootName}.cs`, content: file.text(blocks) }];
  }
}

/** The attributes that write an enum as text, and that keep a member's JSON value. */
const ENUM_ATTRIBUTES = {
  'system-text-json': {
    converter: '[JsonConverter(typeof(JsonStringEnumConverter))]',
    usings: ['System.Text.Json.Serialization'],
    member: (value: string) => `[JsonStringEnumMemberName(${quote(value, 'csharp')})]`,
  },
  newtonsoft: {
    converter: '[JsonConverter(typeof(StringEnumConverter))]',
    usings: ['Newtonsoft.Json', 'Newtonsoft.Json.Converters', 'System.Runtime.Serialization'],
    member: (value: string) => `[EnumMember(Value = ${quote(value, 'csharp')})]`,
  },
} as const;

const NO_CLASS = '// The input holds no object: there is no class to write.\n';

class CSharpFile {
  private readonly usings = new Set<string>();

  constructor(
    private readonly options: CSharpOptions,
    private readonly namespace: string,
    /** The enums of the model: value types, like `int`. */
    private readonly enums: ReadonlySet<string> = new Set(),
  ) {}

  /** A C# value type: `?` makes it nullable, and it is never `required`. */
  private isValueType(text: string): boolean {
    return VALUE_TYPES.has(text) || this.enums.has(text);
  }

  /**
   * An enum written as text by the serializer, its members in PascalCase, each JSON value
   * kept by an attribute when the member is spelt otherwise (.NET 9 for System.Text.Json).
   */
  enumType(enumeration: EnumType): string {
    const names = enumMembers(enumeration.values, 'pascal', RESERVED_MEMBERS.csharp);
    const serializer = this.options.serializer;
    const attributes = serializer === 'none' ? undefined : ENUM_ATTRIBUTES[serializer];
    attributes?.usings.forEach((name) => this.usings.add(name));
    const members = enumeration.values.map((value, index) => {
      const name = names[index] ?? value;
      const lines: string[] = [];
      if (attributes !== undefined && name !== value) {
        lines.push(`${INDENT}${attributes.member(value)}`);
      }
      lines.push(`${INDENT}${name},`);
      return lines.join('\n');
    });
    const head = attributes === undefined ? '' : `${attributes.converter}\n`;
    return `${head}public enum ${enumeration.name}\n{\n${members.join('\n')}\n}\n`;
  }

  text(blocks: readonly string[]): string {
    const head: string[] = [];
    if (this.usings.size > 0) {
      head.push(
        `${[...this.usings]
          .sort()
          .map((name) => `using ${name};`)
          .join('\n')}\n`,
      );
    }
    if (this.namespace !== '') head.push(`namespace ${this.namespace};\n`);
    return [...head, ...blocks].join('\n');
  }

  type(shape: ObjectShape): string {
    // A member is named neither like its type nor like one of its type parameters.
    const namer = new MemberNamer('pascal', RESERVED_MEMBERS.csharp, [
      shape.name,
      ...(shape.parameters ?? []),
    ]);
    const properties = shape.fields.map((field) => {
      const name = namer.name(field.key);
      const { type, nullable } = splitNull(field.type);
      const text = this.typeText(type);
      const maybeMissing = nullable || field.optional;
      const valueType = this.isValueType(text);
      const mark = maybeMissing && (valueType || this.options.nullable) ? '?' : '';
      const required = !maybeMissing && !valueType && this.options.nullable ? 'required ' : '';
      const bigNote =
        this.options.serializer === 'system-text-json' && hasBigInteger(field.type)
          ? BIG_NOTE
          : undefined;
      const note = joinNotes(typeNote(field.type, true), bigNote);
      const lines: string[] = [];
      const attribute = this.nameAttribute(field.key, name);
      if (attribute !== undefined) lines.push(`${INDENT}${attribute}`);
      lines.push(
        `${INDENT}public ${required}${text}${mark} ${name} { get; ${this.options.setter}; }${note === undefined ? '' : ` // ${note}`}`,
      );
      return lines.join('\n');
    });
    const body = properties.length > 0 ? `${properties.join('\n\n')}\n` : '';
    return `public ${this.options.kind} ${shape.name}${parameterList(shape)}\n{\n${body}}\n`;
  }

  private nameAttribute(key: string, name: string): string | undefined {
    if (key === name) return undefined;
    switch (this.options.serializer) {
      case 'system-text-json':
        this.usings.add('System.Text.Json.Serialization');
        return `[JsonPropertyName(${quote(key, 'csharp')})]`;
      case 'newtonsoft':
        this.usings.add('Newtonsoft.Json');
        return `[JsonProperty(${quote(key, 'csharp')})]`;
      case 'none':
        return undefined;
    }
  }

  private typeText(type: TypeRef): string {
    switch (type.kind) {
      case 'string':
        if (type.format === 'date') {
          this.usings.add('System');
          return 'DateOnly';
        }
        if (type.format === 'date-time') {
          this.usings.add('System');
          return 'DateTimeOffset';
        }
        return 'string';
      case 'integer':
        if (type.range === 'big') {
          this.usings.add('System.Numerics');
          return 'BigInteger';
        }
        return type.range === undefined ? 'int' : INTEGERS[type.range];
      case 'number':
        if (type.precision === 'decimal') return 'decimal';
        return type.precision === 'single' ? 'float' : 'double';
      case 'boolean':
        return 'bool';
      case 'object':
        return `${type.shape.name}${argumentList(type.arguments, (item) => this.itemText(item))}`;
      case 'enum':
        return type.enumeration.name;
      case 'array':
        this.usings.add('System.Collections.Generic');
        return `List<${this.itemText(type.item)}>`;
      case 'map':
        this.usings.add('System.Collections.Generic');
        return `Dictionary<string, ${this.itemText(type.value)}>`;
      default:
        return boundParameter(type) ?? 'object';
    }
  }

  private itemText(type: TypeRef): string {
    const { type: plain, nullable } = splitNull(type);
    const text = this.typeText(plain);
    return nullable && (this.isValueType(text) || this.options.nullable) ? `${text}?` : text;
  }
}
