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
import { argumentList, parameterList, someType, splitNull } from './TypeWalk';

/** Kotlin options (spec 2.7). */
export interface KotlinOptions {
  /** The library that reads the JSON: it decides the annotations. */
  readonly library: 'kotlinx' | 'jackson' | 'gson' | 'moshi' | 'none';
  /** `var` rather than `val`. */
  readonly mutable: boolean;
  /** `= null` after the fields that may be missing or null. */
  readonly nullDefaults: boolean;
  readonly packageName: string;
}

export const KOTLIN_DEFAULTS: KotlinOptions = {
  library: 'kotlinx',
  mutable: false,
  nullDefaults: true,
  packageName: '',
};

const INDENT = '    ';

/** Types the generated code may import: a class of that name would hide one of them. */
const IMPORTED_NAMES = [
  'Serializable',
  'SerialName',
  'JsonElement',
  'JsonPrimitive',
  'JsonProperty',
  'SerializedName',
  'Json',
  'JsonClass',
  'LocalDate',
  'OffsetDateTime',
  'BigInteger',
];

/** Fixed notes on an integer past 64 bits (always in English). */
const BIG_NOTES = {
  kotlinx: 'A number past 64 bits: kept as its JSON value.',
  moshi: 'BigInteger needs a JsonAdapter with Moshi.',
} as const;

/** Fixed note: kotlinx.serialization has no serializer for BigDecimal (in English). */
const DECIMAL_NOTE = 'An exact decimal: kept as its JSON value.';

/** The Kotlin type of each integer size; `Int` when the size is not given. */
const INTEGERS = { int8: 'Byte', int16: 'Short', int64: 'Long' } as const;

/** An exact decimal (`BigDecimal`) somewhere in the type. */
function hasDecimal(type: TypeRef): boolean {
  return someType(type, (inner) => inner.kind === 'number' && inner.precision === 'decimal');
}

/** The annotation that keeps a JSON name, and its import, per library. */
const NAME_ANNOTATIONS = {
  kotlinx: { name: 'SerialName', from: 'kotlinx.serialization.SerialName' },
  jackson: { name: 'JsonProperty', from: 'com.fasterxml.jackson.annotation.JsonProperty' },
  gson: { name: 'SerializedName', from: 'com.google.gson.annotations.SerializedName' },
  moshi: { name: 'Json', from: 'com.squareup.moshi.Json' },
} as const;

/**
 * Kotlin data classes from a type model: one constructor property per key, annotated for
 * kotlinx.serialization, Jackson, Gson or Moshi when the key is not the property's name.
 * Dates become `java.time` types with Jackson only: the other libraries need an adapter.
 */
export class KotlinEmitter implements CodeEmitter<KotlinOptions> {
  readonly language = 'kotlin';
  readonly defaults = KOTLIN_DEFAULTS;

  naming(): EmitterNaming {
    return {
      reserved: new Set([...RESERVED_NAMES.kotlin, ...IMPORTED_NAMES]),
      inference: {},
    };
  }

  emitFiles(model: TypeModel, options: KotlinOptions): readonly GeneratedFile[] {
    const writer = new KotlinWriter(options);
    const blocks: string[] = [];
    if (model.root.kind !== 'object') {
      blocks.push(`typealias ${model.rootName} = ${writer.typeText(model.root)}\n`);
    }
    model.shapes.forEach((shape) => blocks.push(writer.dataClass(shape)));
    model.enums.forEach((enumeration) => blocks.push(writer.enumClass(enumeration)));
    return [{ name: `${model.rootName}.kt`, content: writer.file(blocks) }];
  }
}

class KotlinWriter {
  private readonly imports = new Set<string>();

  constructor(private readonly options: KotlinOptions) {}

  file(blocks: readonly string[]): string {
    const segments = packageSegments(this.options.packageName, RESERVED_MEMBERS.kotlin);
    const head: string[] = [];
    if (segments.length > 0) head.push(`package ${segments.join('.')}\n`);
    if (this.imports.size > 0) {
      head.push(
        `${[...this.imports]
          .sort()
          .map((name) => `import ${name}`)
          .join('\n')}\n`,
      );
    }
    return `${[...head, ...blocks].join('\n')}\n`.replace(/\n+$/, '\n');
  }

  dataClass(shape: ObjectShape): string {
    const annotations = this.classAnnotations();
    if (shape.fields.length === 0) {
      return `${annotations}class ${shape.name}${parameterList(shape)}\n`;
    }
    const namer = new MemberNamer('camel', RESERVED_MEMBERS.kotlin);
    const keyword = this.options.mutable ? 'var' : 'val';
    const properties = shape.fields.map((field) => {
      const name = namer.name(field.key);
      const { type, nullable } = splitNull(field.type);
      const maybeMissing = nullable || field.optional;
      const text = `${this.typeText(type)}${maybeMissing ? '?' : ''}`;
      const fallback = maybeMissing && this.options.nullDefaults ? ' = null' : '';
      const library = this.options.library;
      const bigNote =
        (library === 'kotlinx' || library === 'moshi') && hasBigInteger(field.type)
          ? BIG_NOTES[library]
          : undefined;
      const decimalNote =
        library === 'kotlinx' && hasDecimal(field.type) ? DECIMAL_NOTE : undefined;
      const note = joinNotes(typeNote(field.type, true), bigNote, decimalNote);
      return `${INDENT}${this.nameAnnotation(field.key, name)}${keyword} ${name}: ${text}${fallback},${note === undefined ? '' : ` // ${note}`}`;
    });
    return `${annotations}data class ${shape.name}${parameterList(shape)}(\n${properties.join('\n')}\n)\n`;
  }

  /** An enum class: upper-case constants, each JSON value kept by the library's annotation. */
  enumClass(enumeration: EnumType): string {
    const names = enumMembers(enumeration.values, 'constant', RESERVED_MEMBERS.kotlin);
    const constants = enumeration.values.map((value, index) => {
      const name = names[index] ?? value;
      const comma = index < enumeration.values.length - 1 ? ',' : '';
      return `${INDENT}${this.nameAnnotation(value, name)}${name}${comma}`;
    });
    let head = '';
    if (this.options.library === 'kotlinx') {
      this.imports.add('kotlinx.serialization.Serializable');
      head = '@Serializable\n';
    }
    return `${head}enum class ${enumeration.name} {\n${constants.join('\n')}\n}\n`;
  }

  private classAnnotations(): string {
    switch (this.options.library) {
      case 'kotlinx':
        this.imports.add('kotlinx.serialization.Serializable');
        return '@Serializable\n';
      case 'moshi':
        this.imports.add('com.squareup.moshi.JsonClass');
        return '@JsonClass(generateAdapter = true)\n';
      default:
        return '';
    }
  }

  private nameAnnotation(key: string, name: string): string {
    if (key === name || this.options.library === 'none') return '';
    const annotation = NAME_ANNOTATIONS[this.options.library];
    this.imports.add(annotation.from);
    const argument = this.options.library === 'moshi' ? 'name = ' : '';
    return `@${annotation.name}(${argument}${quote(key, 'kotlin')}) `;
  }

  typeText(type: TypeRef): string {
    switch (type.kind) {
      case 'string':
        if (this.options.library === 'jackson' && type.format === 'date') {
          this.imports.add('java.time.LocalDate');
          return 'LocalDate';
        }
        if (this.options.library === 'jackson' && type.format === 'date-time') {
          this.imports.add('java.time.OffsetDateTime');
          return 'OffsetDateTime';
        }
        return 'String';
      case 'integer':
        if (type.range === 'big' && this.options.library === 'kotlinx') {
          // kotlinx.serialization has no serializer for BigInteger.
          this.imports.add('kotlinx.serialization.json.JsonPrimitive');
          return 'JsonPrimitive';
        }
        if (type.range === 'big') {
          this.imports.add('java.math.BigInteger');
          return 'BigInteger';
        }
        return type.range === undefined ? 'Int' : INTEGERS[type.range];
      case 'number':
        if (type.precision === 'decimal' && this.options.library === 'kotlinx') {
          // kotlinx.serialization has no serializer for BigDecimal either.
          this.imports.add('kotlinx.serialization.json.JsonPrimitive');
          return 'JsonPrimitive';
        }
        if (type.precision === 'decimal') {
          this.imports.add('java.math.BigDecimal');
          return 'BigDecimal';
        }
        return type.precision === 'single' ? 'Float' : 'Double';
      case 'boolean':
        return 'Boolean';
      case 'object':
        return `${type.shape.name}${argumentList(type.arguments, (item) => this.itemText(item))}`;
      case 'enum':
        return type.enumeration.name;
      case 'array':
        return `List<${this.itemText(type.item)}>`;
      case 'map':
        return `Map<String, ${this.itemText(type.value)}>`;
      default:
        return boundParameter(type) ?? this.looseType();
    }
  }

  private itemText(type: TypeRef): string {
    const { type: plain, nullable } = splitNull(type);
    return `${this.typeText(plain)}${nullable ? '?' : ''}`;
  }

  /** kotlinx.serialization cannot read `Any`: it keeps the raw JSON element instead. */
  private looseType(): string {
    if (this.options.library !== 'kotlinx') return 'Any';
    this.imports.add('kotlinx.serialization.json.JsonElement');
    return 'JsonElement';
  }
}
