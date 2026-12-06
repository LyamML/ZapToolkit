import type { CodeEmitter, EmitterNaming, GeneratedFile } from './CodeEmitter';
import { quote } from './LiteralEscaper';
import { MemberNamer, packageSegments, RESERVED_MEMBERS, RESERVED_NAMES } from './NameResolver';
import type { ObjectShape, TypeModel, TypeRef } from './TypeModel';
import { hasBigInteger, joinNotes, typeNote } from './TypeNotes';
import { splitNull } from './TypeWalk';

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
  'int',
  'long',
  'double',
  'bool',
  'BigInteger',
  'DateOnly',
  'DateTimeOffset',
]);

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
    if (model.shapes.length === 0) {
      const file = new CSharpFile(options, namespace);
      return [{ name: `${model.rootName}.cs`, content: file.text([NO_CLASS]) }];
    }
    if (options.files === 'separate') {
      return model.shapes.map((shape) => {
        const file = new CSharpFile(options, namespace);
        return { name: `${shape.name}.cs`, content: file.text([file.type(shape)]) };
      });
    }
    const file = new CSharpFile(options, namespace);
    const blocks = model.shapes.map((shape) => file.type(shape));
    return [{ name: `${model.rootName}.cs`, content: file.text(blocks) }];
  }
}

const NO_CLASS = '// The JSON holds no object: there is no class to write.\n';

class CSharpFile {
  private readonly usings = new Set<string>();

  constructor(
    private readonly options: CSharpOptions,
    private readonly namespace: string,
  ) {}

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
    const namer = new MemberNamer('pascal', RESERVED_MEMBERS.csharp, [shape.name]);
    const properties = shape.fields.map((field) => {
      const name = namer.name(field.key);
      const { type, nullable } = splitNull(field.type);
      const text = this.typeText(type);
      const maybeMissing = nullable || field.optional;
      const valueType = VALUE_TYPES.has(text);
      const mark = maybeMissing && (valueType || this.options.nullable) ? '?' : '';
      const required = !maybeMissing && !valueType && this.options.nullable ? 'required ' : '';
      const bigNote =
        this.options.serializer === 'system-text-json' && hasBigInteger(field.type)
          ? BIG_NOTE
          : undefined;
      const note = joinNotes(typeNote(field.type), bigNote);
      const lines: string[] = [];
      const attribute = this.nameAttribute(field.key, name);
      if (attribute !== undefined) lines.push(`${INDENT}${attribute}`);
      lines.push(
        `${INDENT}public ${required}${text}${mark} ${name} { get; ${this.options.setter}; }${note === undefined ? '' : ` // ${note}`}`,
      );
      return lines.join('\n');
    });
    const body = properties.length > 0 ? `${properties.join('\n\n')}\n` : '';
    return `public ${this.options.kind} ${shape.name}\n{\n${body}}\n`;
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
        return type.range === 'int64' ? 'long' : 'int';
      case 'number':
        return 'double';
      case 'boolean':
        return 'bool';
      case 'object':
        return type.shape.name;
      case 'array':
        this.usings.add('System.Collections.Generic');
        return `List<${this.itemText(type.item)}>`;
      case 'map':
        this.usings.add('System.Collections.Generic');
        return `Dictionary<string, ${this.itemText(type.value)}>`;
      default:
        return 'object';
    }
  }

  private itemText(type: TypeRef): string {
    const { type: plain, nullable } = splitNull(type);
    const text = this.typeText(plain);
    return nullable && (VALUE_TYPES.has(text) || this.options.nullable) ? `${text}?` : text;
  }
}
