import type { CodeEmitter, EmitterNaming, GeneratedFile } from './CodeEmitter';
import { quote } from './LiteralEscaper';
import { MemberNamer, packageSegments, RESERVED_MEMBERS, RESERVED_NAMES } from './NameResolver';
import type { ObjectShape, TypeModel, TypeRef } from './TypeModel';
import { typeNote } from './TypeNotes';
import { splitNull } from './TypeWalk';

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
  serializedName: 'com.google.gson.annotations.SerializedName',
} as const;

const LOMBOK = ['Data', 'Builder', 'NoArgsConstructor', 'AllArgsConstructor'] as const;

const BOXED: Readonly<Record<string, string>> = {
  int: 'Integer',
  long: 'Long',
  double: 'Double',
  boolean: 'Boolean',
};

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
    const reserved = new Set(RESERVED_NAMES.java);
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
    if (main === undefined) {
      return [{ name: `${folder}${model.rootName}.java`, content: noClassFile(segments) }];
    }
    if (options.files === 'separate') {
      return model.shapes.map((shape) => {
        const file = new JavaFile(options, segments);
        file.addClass(shape, 0, []);
        return { name: `${folder}${shape.name}.java`, content: file.text() };
      });
    }
    const file = new JavaFile(options, segments);
    file.addClass(main, 0, others);
    return [{ name: `${folder}${main.name}.java`, content: file.text() }];
  }
}

function noClassFile(segments: readonly string[]): string {
  const head = segments.length > 0 ? `package ${segments.join('.')};\n\n` : '';
  return `${head}// The JSON holds no object: there is no class to write.\n`;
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

  /** A class (or record), with `nested` written inside it as static classes. */
  addClass(shape: ObjectShape, depth: number, nested: readonly ObjectShape[]): void {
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
      this.addClass(inner, depth + 1, []);
    });
    this.body.push(`${pad}}`);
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
        note: typeNote(field.type),
      };
    });
  }

  /** The annotation that keeps the JSON name of a renamed field, if any. */
  private nameAnnotation(field: JavaField): string | undefined {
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
    annotations.push(...this.includeAnnotation(fields));
    const declaration = `public ${nested ? 'static ' : ''}class ${shape.name} {`;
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
    const compared = fields.map((field) => {
      if (field.type === 'double') return `Double.compare(${field.name}, other.${field.name}) == 0`;
      if (field.primitive) return `${field.name} == other.${field.name}`;
      return `Objects.deepEquals(${field.name}, other.${field.name})`;
    });
    const names = fields.map((field) => field.name).join(', ');
    const hash = hasArray
      ? `Arrays.deepHashCode(new Object[] {${names}})`
      : `Objects.hash(${names})`;
    const shown = fields.map(
      (field, index) =>
        `${index === 0 ? '' : ', '}${field.name}=" + ${field.array ? `Arrays.toString(${field.name})` : field.name}`,
    );
    const toString =
      fields.length === 0 ? `"${shape.name}{}"` : `"${shape.name}{${shown.join(' + "')} + "}"`;
    return [
      [
        `${pad}@Override`,
        `${pad}public boolean equals(Object o) {`,
        `${body}if (this == o) return true;`,
        `${body}if (!(o instanceof ${shape.name})) return false;`,
        ...(fields.length === 0
          ? [`${body}return true;`]
          : [
              `${body}${shape.name} other = (${shape.name}) o;`,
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
    const declaration = `${pad}public record ${shape.name}(`;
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
        return box(type.range === 'int64' ? 'long' : 'int');
      case 'number':
        if (options.bigDecimal) {
          this.imports.add(IMPORTS.bigDecimal);
          return 'BigDecimal';
        }
        return box('double');
      case 'boolean':
        return box('boolean');
      case 'object':
        return type.shape.name;
      case 'array': {
        if (options.lists === 'array') {
          return `${this.typeText(splitNull(type.item).type, false)}[]`;
        }
        this.imports.add(IMPORTS.list);
        return `List<${this.typeText(splitNull(type.item).type, true)}>`;
      }
      case 'map':
        this.imports.add(IMPORTS.map);
        return `Map<String, ${this.typeText(splitNull(type.value).type, true)}>`;
      default:
        // Unknown, null alone, or values of several types.
        return 'Object';
    }
  }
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
  const build = withConstructor
    ? [`${body}${INDENT}return new ${shape.name}(${fields.map((f) => f.name).join(', ')});`]
    : [
        `${body}${INDENT}${shape.name} result = new ${shape.name}();`,
        ...fields.map((field) => `${body}${INDENT}result.${field.name} = ${field.name};`),
        `${body}${INDENT}return result;`,
      ];
  return [
    [`${pad}public static Builder builder() { return new Builder(); }`],
    [
      `${pad}public static class Builder {`,
      ...fields.map((field) => `${body}private ${field.type} ${field.name};`),
      ...(fields.length > 0 ? [''] : []),
      ...fields.map(
        (field) =>
          `${body}public Builder ${field.name}(${field.type} ${field.name}) { this.${field.name} = ${field.name}; return this; }`,
      ),
      ...(fields.length > 0 ? [''] : []),
      `${body}public ${shape.name} build() {`,
      ...build,
      `${body}}`,
      `${pad}}`,
    ],
  ];
}
