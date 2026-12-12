import type { CodeEmitter, EmitterNaming, GeneratedFile } from './CodeEmitter';
import { quote } from './LiteralEscaper';
import { MemberNamer, RESERVED_MEMBERS, RESERVED_NAMES } from './NameResolver';
import type { EnumType, Field, ObjectShape, TypeModel, TypeRef } from './TypeModel';
import { enumMembers } from './EnumNaming';
import { typeNote } from './TypeNotes';
import { dependencyOrder, splitNull } from './TypeWalk';

/** Python options (spec 2.7, D-055 § 3: Pydantic v2 by default). */
export interface PythonOptions {
  readonly style: 'pydantic' | 'dataclass' | 'typeddict';
  /** `Optional[str]` and `List[str]` for 3.9, `str | None` and `list[str]` from 3.10. */
  readonly version: '3.9' | '3.10';
}

export const PYTHON_DEFAULTS: PythonOptions = { style: 'pydantic', version: '3.10' };

const INDENT = '    ';

/** Import groups in the order PEP 8 gives them. */
const STANDARD_MODULES = ['__future__', 'dataclasses', 'datetime', 'decimal', 'enum', 'typing'];
const THIRD_PARTY_MODULES = ['pydantic', 'typing_extensions'];

const KEYWORDS = RESERVED_MEMBERS.python;

/** Methods of `BaseModel` that a field of the same name would hide (Pydantic warns). */
const PYDANTIC_MEMBERS: ReadonlySet<string> = new Set([
  ...KEYWORDS,
  'copy',
  'dict',
  'json',
  'schema',
  'schema_json',
  'construct',
  'validate',
  'parse_obj',
  'parse_raw',
  'parse_file',
  'from_orm',
  'update_forward_refs',
]);

/**
 * Python classes from a type model: Pydantic v2 models, dataclasses or TypedDicts, written
 * children first so that every name is defined before it is used.
 */
export class PythonEmitter implements CodeEmitter<PythonOptions> {
  readonly language = 'python';
  readonly defaults = PYTHON_DEFAULTS;

  naming(): EmitterNaming {
    return { reserved: RESERVED_NAMES.python, inference: {} };
  }

  emitFiles(model: TypeModel, options: PythonOptions): readonly GeneratedFile[] {
    const writer = new PythonWriter(options);
    const { order, cyclic } = dependencyOrder(model.shapes);
    if (cyclic) writer.use('__future__', 'annotations');
    const blocks = [
      ...model.enums.map((enumeration) => writer.enumClass(enumeration)),
      ...order.map((shape) => writer.shape(shape)),
    ];
    if (model.root.kind !== 'object') {
      blocks.push(`${model.rootName} = ${writer.typeText(model.root)}\n`);
    }
    return [{ name: `${snakeFile(model.rootName)}.py`, content: writer.file(blocks) }];
  }
}

/** The module name of a type: snake case, a keyword given a `_` suffix (`class_.py`). */
function snakeFile(name: string): string {
  const file = name.replace(/(?<=[a-z0-9])([A-Z])/g, '_$1').toLowerCase();
  return KEYWORDS.has(file) ? `${file}_` : file;
}

class PythonWriter {
  private readonly imports = new Map<string, Set<string>>();

  constructor(private readonly options: PythonOptions) {}

  use(module: string, name: string): void {
    const names = this.imports.get(module) ?? new Set<string>();
    names.add(name);
    this.imports.set(module, names);
  }

  file(blocks: readonly string[]): string {
    const group = (modules: readonly string[]) =>
      modules
        .filter((module) => this.imports.has(module))
        .map(
          (module) =>
            `from ${module} import ${[...(this.imports.get(module) ?? [])].sort().join(', ')}`,
        )
        .join('\n');
    const groups = [group(STANDARD_MODULES), group(THIRD_PARTY_MODULES)].filter(
      (text) => text !== '',
    );
    const head = groups.length > 0 ? [`${groups.join('\n\n')}\n`] : [];
    return [...head, ...blocks].join('\n\n');
  }

  /** A text enum (`str, Enum`): its members compare and serialise as their JSON values. */
  enumClass(enumeration: EnumType): string {
    this.use('enum', 'Enum');
    const names = enumMembers(enumeration.values, 'constant', KEYWORDS);
    const lines = enumeration.values.map(
      (value, index) => `${INDENT}${names[index] ?? value} = ${quote(value, 'python')}`,
    );
    return classBlock(`class ${enumeration.name}(str, Enum):`, lines);
  }

  shape(shape: ObjectShape): string {
    switch (this.options.style) {
      case 'pydantic':
        return this.pydantic(shape);
      case 'dataclass':
        return this.dataclass(shape);
      case 'typeddict':
        return this.typedDict(shape);
    }
  }

  private pydantic(shape: ObjectShape): string {
    this.use('pydantic', 'BaseModel');
    // Pydantic keeps `model_*` for itself: such a key gets another name and an alias.
    const namer = new MemberNamer('snake', PYDANTIC_MEMBERS, [], (name) =>
      name.startsWith('model_') ? `field_${name}` : name,
    );
    const lines = shape.fields.map((field) => {
      const name = namer.name(field.key);
      const { text, missing } = this.fieldType(field);
      const settings: string[] = [];
      if (missing) settings.push('default=None');
      if (name !== field.key) settings.push(`alias=${quote(field.key, 'python')}`);
      let value = '';
      if (name !== field.key) {
        this.use('pydantic', 'Field');
        value = ` = Field(${settings.join(', ')})`;
      } else if (missing) {
        value = ' = None';
      }
      return `${INDENT}${name}: ${text}${value}${noteOf(field)}`;
    });
    return classBlock(`class ${shape.name}(BaseModel):`, lines);
  }

  private dataclass(shape: ObjectShape): string {
    this.use('dataclasses', 'dataclass');
    const namer = new MemberNamer('snake', KEYWORDS);
    const named = shape.fields.map((field) => ({ field, name: namer.name(field.key) }));
    const lines = named
      .map(({ field, name }) => ({ field, name, ...this.fieldType(field) }))
      // A field with a default may not come before one without.
      .sort((a, b) => Number(a.missing) - Number(b.missing))
      .map(({ field, name, text, missing }) => {
        let value = missing ? ' = None' : '';
        if (name !== field.key) {
          this.use('dataclasses', 'field');
          const metadata = `metadata={"json": ${quote(field.key, 'python')}}`;
          value = ` = field(${missing ? 'default=None, ' : ''}${metadata})`;
        }
        return `${INDENT}${name}: ${text}${value}${noteOf(field)}`;
      });
    return classBlock(`@dataclass\nclass ${shape.name}:`, lines);
  }

  /** A TypedDict keeps the JSON keys; one that is no identifier needs the functional form. */
  private typedDict(shape: ObjectShape): string {
    this.use('typing', 'TypedDict');
    const entries = shape.fields.map((field) => {
      const { type, nullable } = splitNull(field.type);
      let text = this.typeText(type);
      if (nullable) text = this.optional(text);
      if (field.optional) {
        this.use('typing_extensions', 'NotRequired');
        text = `NotRequired[${text}]`;
      }
      return { field, text };
    });
    const plain = shape.fields.every((field) => isPythonName(field.key));
    if (plain) {
      const lines = entries.map(
        ({ field, text }) => `${INDENT}${field.key}: ${text}${noteOf(field)}`,
      );
      return classBlock(`class ${shape.name}(TypedDict):`, lines);
    }
    const lines = entries.map(
      ({ field, text }) => `${INDENT}${quote(field.key, 'python')}: ${text},${noteOf(field)}`,
    );
    return `${shape.name} = TypedDict(${quote(shape.name, 'python')}, {\n${lines.join('\n')}\n})\n`;
  }

  private fieldType(field: Field): { text: string; missing: boolean } {
    const { type, nullable } = splitNull(field.type);
    const missing = nullable || field.optional;
    const text = this.typeText(type);
    return { text: missing ? this.optional(text) : text, missing };
  }

  private optional(text: string): string {
    if (text === 'Any') return text;
    if (this.options.version === '3.10') return `${text} | None`;
    this.use('typing', 'Optional');
    return `Optional[${text}]`;
  }

  typeText(type: TypeRef): string {
    const modern = this.options.version === '3.10';
    switch (type.kind) {
      case 'string':
        // Only Pydantic turns the text into a date when reading.
        if (this.options.style === 'pydantic' && type.format === 'date') {
          this.use('datetime', 'date');
          return 'date';
        }
        if (this.options.style === 'pydantic' && type.format === 'date-time') {
          this.use('datetime', 'datetime');
          return 'datetime';
        }
        return 'str';
      case 'integer':
        return 'int';
      case 'number':
        // Pydantic reads an exact decimal from a JSON number; the others keep the float.
        if (type.precision === 'decimal' && this.options.style === 'pydantic') {
          this.use('decimal', 'Decimal');
          return 'Decimal';
        }
        return 'float';
      case 'boolean':
        return 'bool';
      case 'object':
        return type.shape.name;
      case 'enum':
        return type.enumeration.name;
      case 'array': {
        const item = this.itemText(type.item);
        if (modern) return `list[${item}]`;
        this.use('typing', 'List');
        return `List[${item}]`;
      }
      case 'map': {
        const value = this.itemText(type.value);
        if (modern) return `dict[str, ${value}]`;
        this.use('typing', 'Dict');
        return `Dict[str, ${value}]`;
      }
      case 'union': {
        // A union the code declares is written as such; values of several types in a
        // sample stay `Any`, with their note.
        const { type: plain, nullable } = splitNull(type);
        if (type.declared !== true || plain.kind !== 'union') break;
        const members = plain.members.map((member) => this.typeText(member));
        const text = modern ? members.join(' | ') : this.union(members);
        return nullable ? this.optional(text) : text;
      }
      default:
        break;
    }
    this.use('typing', 'Any');
    return 'Any';
  }

  private union(members: readonly string[]): string {
    this.use('typing', 'Union');
    return `Union[${members.join(', ')}]`;
  }

  private itemText(type: TypeRef): string {
    const { type: plain, nullable } = splitNull(type);
    const text = this.typeText(plain);
    return nullable ? this.optional(text) : text;
  }
}

function classBlock(head: string, lines: readonly string[]): string {
  return `${head}\n${lines.length > 0 ? lines.join('\n') : `${INDENT}pass`}\n`;
}

function noteOf(field: Field): string {
  const note = typeNote(field.type, false, true);
  return note === undefined ? '' : `  # ${note}`;
}

function isPythonName(key: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) && !KEYWORDS.has(key);
}
