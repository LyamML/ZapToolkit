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
import { typeNote } from './TypeNotes';
import { argumentList, parameterList, splitNull } from './TypeWalk';

/** Java options (D-052 § 2, defaults of D-055 § 3, spec 2.7). */
export interface JavaOptions {
  readonly style: 'class' | 'lombok' | 'record';
  readonly annotations: 'none' | 'jackson' | 'gson';
  /** Class style: getters and setters. */
  readonly accessors: boolean;
  readonly noArgsConstructor: boolean;
  readonly allArgsConstructor: boolean;
  readonly builder: boolean;
  /** `equals`, `hashCode` and `toString`. */
  readonly objectMethods: boolean;
  /** Lombok style: `@Data`, `@Builder`, `@NoArgsConstructor` with `@AllArgsConstructor`. */
  readonly lombokData: boolean;
  readonly lombokBuilder: boolean;
  readonly lombokConstructors: boolean;
  /** Nested static classes in one file, or one file per class (a ZIP). */
  readonly files: 'nested' | 'separate';
  readonly lists: 'list' | 'array';
  readonly dates: 'java-time' | 'string';
  /** Decimals as `BigDecimal` rather than `double`. */
  readonly bigDecimal: boolean;
  readonly packageName: string;
}

export const JAVA_DEFAULTS: JavaOptions = {
  style: 'class',
  annotations: 'jackson',
  accessors: true,
  noArgsConstructor: true,
  allArgsConstructor: false,
  builder: false,
  objectMethods: false,
  lombokData: true,
  lombokBuilder: true,
  lombokConstructors: true,
  files: 'nested',
  lists: 'list',
  dates: 'java-time',
  bigDecimal: false,
  packageName: '',
};

const INDENT = '    ';

const IMPORTS = {
  list: 'java.util.List',
  map: 'java.util.Map',
  objects: 'java.util.Objects',
  arrays: 'java.util.Arrays',
  localDate: 'java.time.LocalDate',
  offsetDateTime: 'java.time.OffsetDateTime',
  bigInteger: 'java.math.BigInteger',
  bigDecimal: 'java.math.BigDecimal',
  jsonProperty: 'com.fasterxml.jackson.annotation.JsonProperty',
  jsonInclude: 'com.fasterxml.jackson.annotation.JsonInclude',
  jsonAutoDetect: 'com.fasterxml.jackson.annotation.JsonAutoDetect',
  serializedName: 'com.google.gson.annotations.SerializedName',
} as const;

/** The simple names of the imported types: a class of that name would hide one of them. */
const IMPORTED_NAMES: readonly string[] = Object.values(IMPORTS).map(
  (name) => name.split('.').pop() ?? name,
);

const LOMBOK = ['Data', 'Builder', 'NoArgsConstructor', 'AllArgsConstructor'] as const;

/**
 * Jackson reads and writes the fields, never the accessors: it would read `getETag()` as
 * `etag` and `isOpen()` as `open`, a second key next to the field's own.
 */
const JACKSON_FIELDS =
  '@JsonAutoDetect(fieldVisibility = JsonAutoDetect.Visibility.ANY, ' +
  'getterVisibility = JsonAutoDetect.Visibility.NONE, ' +
  'isGetterVisibility = JsonAutoDetect.Visibility.NONE, ' +
  'setterVisibility = JsonAutoDetect.Visibility.NONE)';

/** Arrays `Arrays.toString` prints; arrays of objects or of arrays need `deepToString`. */
const PRIMITIVE_ARRAY = /^(?:byte|short|int|long|float|double|boolean)\[\]$/;

const BOXED: Readonly<Record<string, string>> = {
  byte: 'Byte',
  short: 'Short',
  int: 'Integer',
  long: 'Long',
  float: 'Float',
  double: 'Double',
  boolean: 'Boolean',
};

/** The primitive of each integer size; 32 bits when the size is not given. */
const INTEGERS = { int8: 'byte', int16: 'short', int64: 'long' } as const;

/** A field as Java writes it. */
interface JavaField {
  readonly key: string;
  readonly name: string;
  readonly type: string;
  readonly primitive: boolean;
  readonly array: boolean;
  readonly optional: boolean;
  readonly note: string | undefined;
}

/**
 * Java classes from a type model (D-052 § 2): classic classes with their accessors, Lombok
 * or records; Jackson or Gson names when a key is not the field's name; nested static
 * classes in one file, or one file per class. No `Converter` class is imposed (D-054).
 */
export class JavaEmitter implements CodeEmitter<JavaOptions> {
  readonly language = 'java';
  readonly defaults = JAVA_DEFAULTS;

  naming(options: JavaOptions): EmitterNaming {
    const reserved = new Set([...RESERVED_NAMES.java, ...IMPORTED_NAMES]);
    if (options.style === 'lombok') LOMBOK.forEach((name) => reserved.add(name));
    if (options.style === 'class' && options.builder) reserved.add('Builder');
    return {
      reserved,
      inference: { rootItemTakesRootName: true, fileSafeNames: true },
    };
  }

  emitFiles(model: TypeModel, options: JavaOptions): readonly GeneratedFile[] {
    const segments = packageSegments(options.packageName, RESERVED_MEMBERS.java);
    const folder = segments.map((segment) => `${segment}/`).join('');
    const [main, ...others] = model.shapes;
    if (main === undefined && model.enums.length === 0) {
      return [{ name: `${folder}${model.rootName}.java`, content: noClassFile(segments) }];
    }
    const enumFiles = (): GeneratedFile[] =>
      model.enums.map((enumeration) => {
        const file = new JavaFile(options, segments);
        file.addEnum(enumeration, 0);
        return { name: `${folder}${enumeration.name}.java`, content: file.text() };
      });
    // Enums alone (a schema of definitions) are top-level types: one file each.
    if (main === undefined) return enumFiles();
    if (options.files === 'separate') {
      const classes = model.shapes.map((shape) => {
        const file = new JavaFile(options, segments);
        file.addClass(shape, 0, [], []);
        return { name: `${folder}${shape.name}.java`, content: file.text() };
      });
      return [...classes, ...enumFiles()];
    }
    const file = new JavaFile(options, segments);
    file.addClass(main, 0, others, model.enums);
    return [{ name: `${folder}${main.name}.java`, content: file.text() }];
  }
}

function noClassFile(segments: readonly string[]): string {
  const head = segments.length > 0 ? `package ${segments.join('.')};\n\n` : '';
  return `${head}// The input holds no object: there is no class to write.\n`;
}

/** One `.java` file: its package, the imports its classes need, then the classes. */
class JavaFile {
  private readonly imports = new Set<string>();
  private readonly body: string[] = [];

  constructor(
    private readonly options: JavaOptions,
    private readonly segments: readonly string[],
  ) {}

  text(): string {
    const head: string[] = [];
    if (this.segments.length > 0) head.push(`package ${this.segments.join('.')};`, '');
    if (this.imports.size > 0) {
      head.push(...[...this.imports].sort().map((name) => `import ${name};`), '');
    }
    return `${[...head, ...this.body].join('\n')}\n`;
  }

  /** A class (or record), with `nested` and `enums` written inside it (static members). */
  addClass(
    shape: ObjectShape,
    depth: number,
    nested: readonly ObjectShape[],
    enums: readonly EnumType[],
  ): void {
    const pad = INDENT.repeat(depth);
    const fields = this.fieldsOf(shape);
    const lines: string[] = [];
    if (this.options.style === 'record') {
      lines.push(...this.record(shape, fields, pad));
    } else {
      lines.push(...this.classHead(shape, fields, pad, depth > 0));
      lines.push(...this.classBody(shape, fields, pad));
    }
    if (lines.length > 0) this.body.push(...lines);
    nested.forEach((inner) => {
      this.body.push('');
      this.addClass(inner, depth + 1, [], []);
    });
    enums.forEach((enumeration) => {
      this.body.push('');
      this.addEnum(enumeration, depth + 1);
    });
    this.body.push(`${pad}}`);
  }

  /**
   * An enum: one constant per value, upper case, with the JSON value kept by an annotation
   * when the constant is spelt otherwise (`@JsonProperty("in progress") IN_PROGRESS`).
   */
  addEnum(enumeration: EnumType, depth: number): void {
    const pad = INDENT.repeat(depth);
    const names = enumMembers(enumeration.values, 'constant', RESERVED_MEMBERS.java);
    const constants = enumeration.values.map((value, index) => {
      const name = names[index] ?? value;
      const annotation = this.nameAnnotation({ key: value, name });
      const comma = index < enumeration.values.length - 1 ? ',' : '';
      return `${pad}${INDENT}${annotation === undefined ? '' : `${annotation} `}${name}${comma}`;
    });
    this.body.push(`${pad}public enum ${enumeration.name} {`, ...constants, `${pad}}`);
  }

  private fieldsOf(shape: ObjectShape): JavaField[] {
    const namer = new MemberNamer('camel', RESERVED_MEMBERS.java);
    return shape.fields.map((field) => {
      const { type, nullable } = splitNull(field.type);
      const boxed = nullable || field.optional;
      const text = this.typeText(type, boxed);
      return {
        key: field.key,
        name: namer.name(field.key),
        type: text,
        primitive: Object.hasOwn(BOXED, text),
        array: text.endsWith('[]'),
        optional: field.optional,
        note: typeNote(field.type, true),
      };
    });
  }

  /** The annotation that keeps the JSON name of a renamed field or constant, if any. */
  private nameAnnotation(field: Pick<JavaField, 'key' | 'name'>): string | undefined {
    if (field.name === field.key) return undefined;
    switch (this.options.annotations) {
      case 'jackson':
        this.imports.add(IMPORTS.jsonProperty);
        return `@JsonProperty(${quote(field.key, 'java')})`;
      case 'gson':
        this.imports.add(IMPORTS.serializedName);
        return `@SerializedName(${quote(field.key, 'java')})`;
      case 'none':
        return undefined;
    }
  }

  /** Jackson leaves the absent keys out when writing, as the sample had them. */
  private includeAnnotation(fields: readonly JavaField[]): string[] {
    if (this.options.annotations !== 'jackson' || !fields.some((field) => field.optional)) {
      return [];
    }
    this.imports.add(IMPORTS.jsonInclude);
    return ['@JsonInclude(JsonInclude.Include.NON_NULL)'];
  }

  private classHead(
    shape: ObjectShape,
    fields: readonly JavaField[],
    pad: string,
    nested: boolean,
  ): string[] {
    const annotations: string[] = [];
    if (this.options.style === 'lombok') {
      const lombok: string[] = [];
      if (this.options.lombokData) lombok.push('Data');
      if (this.options.lombokBuilder) lombok.push('Builder');
      if (this.options.lombokConstructors) lombok.push('NoArgsConstructor', 'AllArgsConstructor');
      lombok.forEach((name) => this.imports.add(`lombok.${name}`));
      annotations.push(...lombok.map((name) => `@${name}`));
    }
    if (this.options.annotations === 'jackson') {
      this.imports.add(IMPORTS.jsonAutoDetect);
      annotations.push(JACKSON_FIELDS);
    }
    annotations.push(...this.includeAnnotation(fields));
    const declaration = `public ${nested ? 'static ' : ''}class ${shape.name}${parameterList(shape)} {`;
    const lines = [...annotations, declaration].map((line) => `${pad}${line}`);
    for (const field of fields) {
      const inner = `${pad}${INDENT}`;
      const annotation = this.nameAnnotation(field);
      if (annotation !== undefined) lines.push(`${inner}${annotation}`);
      const note = field.note === undefined ? '' : ` // ${field.note}`;
      lines.push(`${inner}private ${field.type} ${field.name};${note}`);
    }
    return lines;
  }

  private classBody(shape: ObjectShape, fields: readonly JavaField[], pad: string): string[] {
    if (this.options.style === 'lombok') return [];
    const blocks: string[][] = [];
    const inner = `${pad}${INDENT}`;
    const options = this.options;
    if (options.noArgsConstructor) {
      blocks.push([`${inner}public ${shape.name}() {`, `${inner}}`]);
    }
    if (options.allArgsConstructor && fields.length > 0) {
      blocks.push(allArgsConstructor(shape, fields, inner));
    }
    if (options.accessors) {
      for (const field of fields) blocks.push(accessors(field, inner));
    }
    if (options.objectMethods) {
      blocks.push(...this.objectMethods(shape, fields, inner));
    }
    if (options.builder) {
      blocks.push(
        ...builder(shape, fields, inner, options.allArgsConstructor && fields.length > 0),
      );
    }
    return blocks.flatMap((block) => ['', ...block]);
  }

  private objectMethods(shape: ObjectShape, fields: readonly JavaField[], pad: string): string[][] {
    const body = `${pad}${INDENT}`;
    const hasArray = fields.some((field) => field.array);
    this.imports.add(IMPORTS.objects);
    if (hasArray) this.imports.add(IMPORTS.arrays);
    // `this.` everywhere: a field may be called `other` or `o` like the locals.
    const compared = fields.map((field) => {
      const mine = `this.${field.name}`;
      const theirs = `other.${field.name}`;
      if (field.type === 'double') return `Double.compare(${mine}, ${theirs}) == 0`;
      if (field.type === 'float') return `Float.compare(${mine}, ${theirs}) == 0`;
      if (field.primitive) return `${mine} == ${theirs}`;
      return `Objects.deepEquals(${mine}, ${theirs})`;
    });
    const names = fields.map((field) => `this.${field.name}`).join(', ');
    const hash = hasArray
      ? `Arrays.deepHashCode(new Object[] {${names}})`
      : `Objects.hash(${names})`;
    const shown = fields.map((field, index) => {
      const value = `this.${field.name}`;
      const text = !field.array
        ? value
        : PRIMITIVE_ARRAY.test(field.type)
          ? `Arrays.toString(${value})`
          : `Arrays.deepToString(${value})`;
      return `${index === 0 ? '' : ', '}${field.name}=" + ${text}`;
    });
    const toString =
      fields.length === 0 ? `"${shape.name}{}"` : `"${shape.name}{${shown.join(' + "')} + "}"`;
    // `Page<?>`: any `Page` is compared, whatever its arguments.
    const anyOf = `${shape.name}${wildcards(shape)}`;
    return [
      [
        `${pad}@Override`,
        `${pad}public boolean equals(Object o) {`,
        `${body}if (this == o) return true;`,
        `${body}if (!(o instanceof ${anyOf})) return false;`,
        ...(fields.length === 0
          ? [`${body}return true;`]
          : [
              `${body}${anyOf} other = (${anyOf}) o;`,
              `${body}return ${compared.join(`\n${body}${INDENT}&& `)};`,
            ]),
        `${pad}}`,
      ],
      [`${pad}@Override`, `${pad}public int hashCode() {`, `${body}return ${hash};`, `${pad}}`],
      [
        `${pad}@Override`,
        `${pad}public String toString() {`,
        `${body}return ${toString};`,
        `${pad}}`,
      ],
    ];
  }

  private record(shape: ObjectShape, fields: readonly JavaField[], pad: string): string[] {
    const inner = `${pad}${INDENT}`;
    const components = fields.map((field, index) => {
      const annotation = this.nameAnnotation(field);
      const comma = index < fields.length - 1 ? ',' : '';
      const note = field.note === undefined ? '' : ` // ${field.note}`;
      return `${inner}${annotation === undefined ? '' : `${annotation} `}${field.type} ${field.name}${comma}${note}`;
    });
    const head = this.includeAnnotation(fields).map((line) => `${pad}${line}`);
    const declaration = `${pad}public record ${shape.name}${parameterList(shape)}(`;
    if (components.length === 0) return [...head, `${declaration}) {`];
    return [...head, declaration, ...components, `${pad}) {`];
  }

  private typeText(type: TypeRef, boxed: boolean): string {
    const options = this.options;
    const box = (name: string) => (boxed ? (BOXED[name] ?? name) : name);
    switch (type.kind) {
      case 'string':
        if (options.dates === 'java-time' && type.format === 'date') {
          this.imports.add(IMPORTS.localDate);
          return 'LocalDate';
        }
        if (options.dates === 'java-time' && type.format === 'date-time') {
          this.imports.add(IMPORTS.offsetDateTime);
          return 'OffsetDateTime';
        }
        return 'String';
      case 'integer':
        if (type.range === 'big') {
          this.imports.add(IMPORTS.bigInteger);
          return 'BigInteger';
        }
        return box(type.range === undefined ? 'int' : INTEGERS[type.range]);
      case 'number':
        if (options.bigDecimal || type.precision === 'decimal') {
          this.imports.add(IMPORTS.bigDecimal);
          return 'BigDecimal';
        }
        return box(type.precision === 'single' ? 'float' : 'double');
      case 'boolean':
        return box('boolean');
      case 'object':
        // Arguments are objects: `Page<Integer>`, never `Page<int>`.
        return `${type.shape.name}${argumentList(type.arguments, (item) => this.typeText(splitNull(item).type, true))}`;
      case 'enum':
        return type.enumeration.name;
      case 'array': {
        if (options.lists === 'array') {
          // `[1, null]` needs `Integer[]`: an `int[]` cannot hold the null.
          const item = splitNull(type.item);
          return `${this.typeText(item.type, item.nullable)}[]`;
        }
        this.imports.add(IMPORTS.list);
        return `List<${this.typeText(splitNull(type.item).type, true)}>`;
      }
      case 'map':
        this.imports.add(IMPORTS.map);
        return `Map<String, ${this.typeText(splitNull(type.value).type, true)}>`;
      default:
        // Unknown, null alone, or values of several types; `T` of its own class.
        return boundParameter(type) ?? 'Object';
    }
  }
}

/** `<?, ?>` for a generic shape, nothing for any other. */
function wildcards(shape: ObjectShape): string {
  const parameters = shape.parameters ?? [];
  return parameters.length === 0 ? '' : `<${parameters.map(() => '?').join(', ')}>`;
}

function capitalized(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

function accessors(field: JavaField, pad: string): string[] {
  const suffix = capitalized(field.name);
  const getter = field.type === 'boolean' ? `is${suffix}` : `get${suffix}`;
  return [
    `${pad}public ${field.type} ${getter}() { return ${field.name}; }`,
    `${pad}public void set${suffix}(${field.type} ${field.name}) { this.${field.name} = ${field.name}; }`,
  ];
}

function allArgsConstructor(
  shape: ObjectShape,
  fields: readonly JavaField[],
  pad: string,
): string[] {
  const parameters = fields.map((field) => `${field.type} ${field.name}`).join(', ');
  return [
    `${pad}public ${shape.name}(${parameters}) {`,
    ...fields.map((field) => `${pad}${INDENT}this.${field.name} = ${field.name};`),
    `${pad}}`,
  ];
}

/** A hand-written builder: `Root.builder().project("Zap").build()`. */
function builder(
  shape: ObjectShape,
  fields: readonly JavaField[],
  pad: string,
  withConstructor: boolean,
): string[][] {
  const body = `${pad}${INDENT}`;
  // A generic class has a generic builder: `Page.<User>builder()`, `new Page<>()`.
  const parameters = parameterList(shape);
  const diamond = parameters === '' ? '' : '<>';
  const type = `${shape.name}${parameters}`;
  const builderType = `Builder${parameters}`;
  const build = withConstructor
    ? [
        `${body}${INDENT}return new ${shape.name}${diamond}(${fields.map((f) => `this.${f.name}`).join(', ')});`,
      ]
    : [
        // `this.` on the right: a field may be called `result` like the local.
        `${body}${INDENT}${type} result = new ${shape.name}${diamond}();`,
        ...fields.map((field) => `${body}${INDENT}result.${field.name} = this.${field.name};`),
        `${body}${INDENT}return result;`,
      ];
  return [
    [
      `${pad}public static ${parameters === '' ? '' : `${parameters} `}${builderType} builder() { return new Builder${diamond}(); }`,
    ],
    [
      `${pad}public static class ${builderType} {`,
      ...fields.map((field) => `${body}private ${field.type} ${field.name};`),
      ...(fields.length > 0 ? [''] : []),
      ...fields.map(
        (field) =>
          `${body}public ${builderType} ${field.name}(${field.type} ${field.name}) { this.${field.name} = ${field.name}; return this; }`,
      ),
      ...(fields.length > 0 ? [''] : []),
      `${body}public ${type} build() {`,
      ...build,
      `${body}}`,
      `${pad}}`,
    ],
  ];
}
