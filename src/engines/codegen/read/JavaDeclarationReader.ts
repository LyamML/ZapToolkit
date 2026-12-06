import type { SyntaxNode } from '@lezer/common';
import { parser } from '@lezer/java';

import { LineIndex, type LineColumn } from '../../json/LineIndex';
import { clipped, MAX_IDENTIFIER, words } from '../NameResolver';
import type { TypeRef } from '../TypeModel';
import { DeclarationModelBuilder } from './DeclarationModelBuilder';
import {
  LossLog,
  SourceReadError,
  type Declaration,
  type DeclarationKind,
  type DeclarationReader,
  type FieldDeclaration,
  type SourceRead,
  type SourceReadLimits,
  type SourceReadOptions,
  type TypeExpr,
} from './Declarations';
import { children, firstError, stringValue } from './SyntaxTree';

const type = (ref: TypeRef): TypeExpr => ({ kind: 'type', type: ref });
const NULL = type({ kind: 'null' });
const ANY = type({ kind: 'unknown', reason: { kind: 'any' } });
const nullable = (expression: TypeExpr): TypeExpr => ({
  kind: 'union',
  members: [expression, NULL],
});

/** Primitive types: never `null`. */
const PRIMITIVES: Readonly<Record<string, TypeRef>> = {
  byte: { kind: 'integer', range: 'int8' },
  short: { kind: 'integer', range: 'int16' },
  int: { kind: 'integer' },
  long: { kind: 'integer', range: 'int64' },
  float: { kind: 'number', precision: 'single' },
  double: { kind: 'number' },
  boolean: { kind: 'boolean' },
  char: { kind: 'string' },
};

/** Classes of the JDK (and of Jackson / Gson for raw JSON) a value of a JSON maps to. */
const KNOWN: ReadonlyMap<string, TypeRef> = new Map<string, TypeRef>([
  ['String', { kind: 'string' }],
  ['CharSequence', { kind: 'string' }],
  ['Character', { kind: 'string' }],
  ['Byte', { kind: 'integer', range: 'int8' }],
  ['Short', { kind: 'integer', range: 'int16' }],
  ['Integer', { kind: 'integer' }],
  ['Long', { kind: 'integer', range: 'int64' }],
  ['BigInteger', { kind: 'integer', range: 'big' }],
  ['Float', { kind: 'number', precision: 'single' }],
  ['Double', { kind: 'number' }],
  ['Number', { kind: 'number' }],
  ['BigDecimal', { kind: 'number', precision: 'decimal' }],
  ['Boolean', { kind: 'boolean' }],
  ['UUID', { kind: 'string', format: 'uuid' }],
  ['URI', { kind: 'string', format: 'uri' }],
  ['URL', { kind: 'string', format: 'uri' }],
  ['LocalDate', { kind: 'string', format: 'date' }],
  // Written with their offset (or in UTC): a full date-time.
  ['Instant', { kind: 'string', format: 'date-time' }],
  ['OffsetDateTime', { kind: 'string', format: 'date-time' }],
  ['ZonedDateTime', { kind: 'string', format: 'date-time' }],
  ['Date', { kind: 'string', format: 'date-time' }],
  ['Timestamp', { kind: 'string', format: 'date-time' }],
  // No offset: not a `date-time` of JSON Schema, so a plain string.
  ['LocalDateTime', { kind: 'string' }],
  ['LocalTime', { kind: 'string' }],
  ['Duration', { kind: 'string' }],
  ['Period', { kind: 'string' }],
  ['Object', { kind: 'unknown', reason: { kind: 'any' } }],
  ['JsonNode', { kind: 'unknown', reason: { kind: 'any' } }],
  ['ObjectNode', { kind: 'unknown', reason: { kind: 'any' } }],
  ['JsonElement', { kind: 'unknown', reason: { kind: 'any' } }],
  ['JsonObject', { kind: 'unknown', reason: { kind: 'any' } }],
]);

const LISTS = new Set([
  'List',
  'ArrayList',
  'LinkedList',
  'Collection',
  'Iterable',
  'Set',
  'HashSet',
  'LinkedHashSet',
  'TreeSet',
  'SortedSet',
  'Queue',
  'Deque',
  'ArrayDeque',
]);

const MAPS = new Set([
  'Map',
  'HashMap',
  'LinkedHashMap',
  'TreeMap',
  'SortedMap',
  'ConcurrentMap',
  'ConcurrentHashMap',
  'Hashtable',
  'EnumMap',
]);

const OPTIONAL_PRIMITIVES: Readonly<Record<string, TypeRef>> = {
  OptionalInt: { kind: 'integer' },
  OptionalLong: { kind: 'integer', range: 'int64' },
  OptionalDouble: { kind: 'number' },
};

/** Annotations that say a value may be `null`, whatever their package. */
const NULLABLE = new Set(['Nullable', 'CheckForNull']);

/**
 * Annotations read, or that change nothing to the types of the JSON: not said in the
 * losses. Jackson's others (`@JsonUnwrapped`, `@JsonValue`, `@JsonTypeInfo`…) change its
 * shape: said.
 */
const SILENT = new Set([
  'JsonProperty',
  'JsonInclude',
  'JsonIgnoreProperties',
  'JsonIgnoreType',
  'JsonPropertyOrder',
  'JsonPropertyDescription',
  'JsonClassDescription',
  'JsonFormat',
  'JsonAlias',
  'JsonDeserialize',
  'JsonSerialize',
  'JsonCreator',
  'JsonAutoDetect',
  'JsonGetter',
  'JsonSetter',
  'JsonRootName',
  'JsonView',
  'JsonManagedReference',
  'JsonBackReference',
  'JsonEnumDefaultValue',
  'JsonPOJOBuilder',
  'SerializedName',
  'JsonIgnore',
  'Expose',
  'Since',
  'Until',
  'NonNull',
  'Nonnull',
  'NotNull',
  'Override',
  'Deprecated',
  'SuppressWarnings',
  'FunctionalInterface',
  'SafeVarargs',
  ...NULLABLE,
]);

const OBJECT_METHODS = new Set(['equals', 'hashCode', 'toString']);

const TYPE_NODES = new Set([
  'PrimitiveType',
  'TypeName',
  'ScopedTypeName',
  'GenericType',
  'ArrayType',
  'Wildcard',
  'AnnotatedType',
]);

const TYPE_ARGUMENTS = new Set(['TypeArguments']);

const DECLARATIONS = new Set(['ClassDeclaration', 'RecordDeclaration', 'EnumDeclaration']);
const NOT_READ = new Set(['InterfaceDeclaration', 'AnnotationTypeDeclaration']);
const SKIPPED = new Set([
  'PackageDeclaration',
  'ImportDeclaration',
  'LineComment',
  'BlockComment',
  ';',
  '{',
  '}',
  ',',
  'ConstructorDeclaration',
  'StaticInitializer',
  'Block',
]);

/** A Java type with what the field it is written on needs to know. */
interface JavaType {
  readonly expression: TypeExpr;
  /** `int`, `boolean`…: never `null`. */
  readonly primitive: boolean;
  /** `Optional<T>`: the field may be missing. */
  readonly optional: boolean;
}

/**
 * Reads Java declarations (classes, records, enums, Lombok, Jackson and Gson annotations)
 * with the Lezer grammar, which builds a syntax tree and runs nothing. A member it cannot
 * read is left out and said in the losses; methods are named, never translated.
 */
export class JavaDeclarationReader implements DeclarationReader {
  read(text: string, options: SourceReadOptions, limits: SourceReadLimits): SourceRead {
    return new JavaReading(text, options, limits).read();
  }
}

class JavaReading {
  private readonly losses = new LossLog();
  private readonly lines: LineIndex;
  /** The text as parsed: `>>` closing generics written `> >`. */
  private readonly text: string;
  private readonly spaces: readonly number[];
  private readonly declarations: Declaration[] = [];
  private readonly counts: Record<DeclarationKind, number> = {
    class: 0,
    record: 0,
    interface: 0,
    type: 0,
    enum: 0,
  };
  private firstError: number | undefined;
  /** The declarations of the input by their qualified name (`Order.Item`), and their names. */
  private readonly declared = new Map<string, string>();
  /** The qualified name of each declaration, by where it starts. */
  private readonly qualified = new Map<number, string>();
  private readonly names = new UniqueNames();
  /** The qualified names of the classes being read, the innermost last. */
  private readonly path: string[] = [];
  /** `@JsonNaming(SnakeCaseStrategy)` of each class being read. */
  private readonly snakeCase: boolean[] = [];

  constructor(
    written: string,
    private readonly options: SourceReadOptions,
    private readonly limits: SourceReadLimits,
  ) {
    this.lines = new LineIndex(written);
    const split = splitClosingAngles(written);
    this.text = split.text;
    this.spaces = split.spaces;
  }

  /** The place in the text pasted of a place in the text parsed. */
  private written(offset: number): LineColumn {
    let low = 0;
    let high = this.spaces.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if ((this.spaces[middle] ?? 0) < offset) low = middle + 1;
      else high = middle;
    }
    return this.lines.at(offset - low);
  }

  read(): SourceRead {
    const program = parser.parse(this.text).topNode;
    this.nameDeclarations(program);
    for (const node of children(program)) {
      if (DECLARATIONS.has(node.name)) this.declaration(node, 0, new Set());
      else this.other(node);
    }
    if (this.counts.class + this.counts.record === 0) {
      // Something that looks like a declaration but could not be read: say where.
      if (this.firstError !== undefined && /\b(?:class|record|enum)\b/.test(this.text)) {
        throw new SourceReadError('invalid-source', {
          position: this.written(this.firstError),
        });
      }
      throw new SourceReadError('no-declaration');
    }
    const model = new DeclarationModelBuilder(this.losses, this.limits).build(this.declarations);
    return { model, losses: this.losses.losses, counts: { ...this.counts } };
  }

  private source(node: SyntaxNode): string {
    return this.text.slice(node.from, node.to);
  }

  /**
   * Names every class, record and enum before reading: a nested class keeps its own name,
   * unless another one has it too (`Order.Item`, `Basket.Item`): then it is qualified by
   * the class that holds it (`OrderItem`, `BasketItem`). Iterative: nesting has no limit
   * here, the reading stops at the depth limit.
   */
  private nameDeclarations(program: SyntaxNode): void {
    const found: { node: SyntaxNode; simple: string; outer: number }[] = [];
    const pending: { node: SyntaxNode; outer: number }[] = [...children(program)]
      .reverse()
      .map((node) => ({ node, outer: -1 }));
    const count = new Map<string, number>();
    for (let item = pending.pop(); item !== undefined; item = pending.pop()) {
      const { node, outer } = item;
      const definition = DECLARATIONS.has(node.name) ? node.getChild('Definition') : null;
      if (definition === null) continue;
      const simple = this.source(definition);
      count.set(simple, (count.get(simple) ?? 0) + 1);
      found.push({ node, simple, outer });
      const index = found.length - 1;
      const body =
        node.getChild('ClassBody') ??
        node.getChild('RecordBody') ??
        node.getChild('EnumBody')?.getChild('EnumBodyDeclarations') ??
        null;
      const inner = body === null ? [] : [...children(body)].reverse();
      for (const member of inner) pending.push({ node: member, outer: index });
    }
    const given: string[] = [];
    const qualifiedNames: string[] = [];
    for (const [index, { node, simple, outer }] of found.entries()) {
      const outerName = given[outer];
      const shared = (count.get(simple) ?? 0) > 1 && outerName !== undefined;
      const name = this.names.give(shared ? `${outerName}${simple}` : simple);
      const qualified = outer === -1 ? simple : `${qualifiedNames[outer] ?? ''}.${simple}`;
      given[index] = name;
      qualifiedNames[index] = qualified;
      if (!this.declared.has(qualified)) this.declared.set(qualified, name);
      this.qualified.set(node.from, qualified);
    }
  }

  /**
   * A class of the input named in a type, seen from the classes being read: `Item` inside
   * `Basket` is `Basket.Item` before a top-level `Item`; `Order.Item` is that one.
   */
  private declaredName(written: string): string | undefined {
    for (let level = this.path.length; level >= 0; level -= 1) {
      const outer = this.path[level - 1];
      const found = this.declared.get(outer === undefined ? written : `${outer}.${written}`);
      if (found !== undefined) return found;
    }
    return undefined;
  }

  /** Something that is no declaration: skipped, said if Zap does not read it or if broken. */
  private other(node: SyntaxNode): void {
    if (SKIPPED.has(node.name)) return;
    if (NOT_READ.has(node.name)) {
      const name = node.getChild('Definition') ?? node.getChild('Identifier');
      this.losses.add({
        kind: 'unsupported',
        name: name === null ? node.name : clipped(this.source(name)),
      });
      return;
    }
    const error = this.errorIn(node);
    if (error !== undefined) this.unreadable(error);
  }

  private unreadable(offset: number): void {
    this.firstError ??= offset;
    this.losses.add({ kind: 'unreadable', line: this.written(offset).line });
  }

  /**
   * Where the first syntax error of a node is, if any. `>>` closing two generics is read
   * as a shift by the grammar, with an error inside the type arguments, but the types are
   * right: an error inside type arguments does not count.
   */
  private errorIn(node: SyntaxNode): number | undefined {
    return firstError(node, TYPE_ARGUMENTS);
  }

  private declaration(node: SyntaxNode, depth: number, outer: ReadonlySet<string>): void {
    if (depth > this.limits.maxDepth) throw new SourceReadError('too-deep');
    const definition = node.getChild('Definition');
    if (definition === null) {
      this.unreadable(this.errorIn(node) ?? node.from);
      return;
    }
    const qualified = this.qualified.get(node.from) ?? this.source(definition);
    const name = this.declared.get(qualified) ?? clipped(this.source(definition));
    const snakeCase = this.classAnnotations(node.getChild('Modifiers'));
    // The parent is looked for from the class that holds this one.
    const superclass = node.getChild('Superclass');
    const parentNode = superclass === null ? undefined : this.typeNodeIn(superclass);
    const parent =
      parentNode === undefined ? undefined : { name: this.typeName(parentNode), node: parentNode };
    this.path.push(qualified);
    this.snakeCase.push(snakeCase);
    try {
      this.declarationBody(node, name, parent, depth, outer);
    } finally {
      this.path.pop();
      this.snakeCase.pop();
    }
  }

  private declarationBody(
    node: SyntaxNode,
    name: string,
    parent: { readonly name: string; readonly node: SyntaxNode } | undefined,
    depth: number,
    outer: ReadonlySet<string>,
  ): void {
    if (node.name === 'EnumDeclaration') {
      this.enumeration(node, name, depth, outer);
      return;
    }
    const scope = new Set(outer);
    const parameters: string[] = [];
    for (const parameter of node.getChild('TypeParameters')?.getChildren('TypeParameter') ?? []) {
      const parameterName = parameter.getChild('Definition');
      if (parameterName === null) continue;
      scope.add(this.source(parameterName));
      parameters.push(clipped(this.source(parameterName)));
    }
    const fields: FieldDeclaration[] = [];
    if (node.name === 'RecordDeclaration') {
      this.counts.record += 1;
      for (const component of node.getChild('RecordHeader')?.getChildren('RecordComponent') ?? []) {
        this.field(component, component.getChildren('Definition'), depth, scope, fields);
      }
    } else {
      this.counts.class += 1;
    }
    // Declared before the classes it holds, so that it comes first in the model.
    const parents =
      parent === undefined
        ? undefined
        : [{ name: parent.name, arguments: this.typeArguments(parent.node, depth, scope) }];
    const declaration: Declaration = {
      kind: 'class',
      name,
      ...(parents === undefined ? {} : { parents }),
      ...(parameters.length === 0 ? {} : { parameters }),
      fields,
    };
    this.declarations.push(declaration);
    const body = node.getChild('ClassBody') ?? node.getChild('RecordBody');
    if (body !== null) this.members(body, depth, scope, fields);
  }

  private enumeration(
    node: SyntaxNode,
    name: string,
    depth: number,
    scope: ReadonlySet<string>,
  ): void {
    this.counts.enum += 1;
    const body = node.getChild('EnumBody');
    const values: string[] = [];
    for (const constant of body?.getChildren('EnumConstant') ?? []) {
      const definition = constant.getChild('Definition');
      if (definition === null) continue;
      const renamed = this.annotations(constant.getChild('Modifiers')).key;
      values.push(renamed ?? this.source(definition));
    }
    this.declarations.push({ kind: 'enum', name, values });
    const declarations = body?.getChild('EnumBodyDeclarations');
    if (declarations !== null && declarations !== undefined) {
      // An enum is written as its value: its fields and their accessors are lost too.
      this.members(declarations, depth, scope, [], false);
    }
  }

  private members(
    body: SyntaxNode,
    depth: number,
    scope: ReadonlySet<string>,
    fields: FieldDeclaration[],
    written = true,
  ): void {
    const methods: string[] = [];
    for (const member of children(body)) {
      if (member.name === 'FieldDeclaration') {
        const error = this.errorIn(member);
        if (error === undefined) {
          const declarators = member
            .getChildren('VariableDeclarator')
            .map((declarator) => declarator.getChild('Definition'))
            .filter((definition) => definition !== null);
          this.field(member, declarators, depth, scope, fields);
        } else {
          this.unreadable(error);
        }
      } else if (member.name === 'MethodDeclaration') {
        const definition = member.getChild('Definition');
        if (definition !== null) methods.push(this.source(definition));
      } else if (DECLARATIONS.has(member.name)) {
        this.declaration(member, depth + 1, scope);
      } else {
        this.other(member);
      }
    }
    const names = new Set(written ? fields.map((field) => field.sourceName ?? field.key) : []);
    for (const method of methods) {
      // `name()` of a record, or of a fluent accessor, is the field itself.
      if (!OBJECT_METHODS.has(method) && !names.has(method) && !isAccessor(method, names)) {
        this.losses.add({ kind: 'method', name: clipped(method) });
      }
    }
  }

  /** The fields of a field declaration (`int a, b;`) or of a record component. */
  private field(
    node: SyntaxNode,
    definitions: readonly SyntaxNode[],
    depth: number,
    scope: ReadonlySet<string>,
    fields: FieldDeclaration[],
  ): void {
    const modifiers = node.getChild('Modifiers');
    if (modifiers?.getChild('static') != null || modifiers?.getChild('transient') != null) {
      return;
    }
    const annotations = this.annotations(modifiers);
    if (annotations.ignored) return;
    const typeNode = this.typeNodeIn(node);
    if (typeNode === undefined) {
      this.unreadable(node.from);
      return;
    }
    const javaType = this.javaType(typeNode, depth, scope);
    for (const definition of definitions) {
      const name = this.source(definition);
      let expression = javaType.expression;
      // `int values[]`: the brackets after the name.
      const dimensions = definition.parent?.getChildren('Dimension').length ?? 0;
      for (let index = 0; index < dimensions; index += 1) {
        expression = { kind: 'array', item: expression };
      }
      const optional = javaType.optional && this.options.optionalAsOptional;
      const mayBeNull =
        annotations.nullable ||
        (javaType.optional && !this.options.optionalAsOptional) ||
        (!javaType.primitive && !javaType.optional && this.options.nullableObjects);
      if (mayBeNull) expression = nullable(expression);
      const key =
        annotations.key ??
        (this.snakeCase[this.snakeCase.length - 1] === true ? snake(name) : name);
      fields.push(
        key === name
          ? { key, type: expression, optional }
          : { key, sourceName: name, type: expression, optional },
      );
    }
  }

  /** The annotations of a member: its JSON name, ignored, nullable; others said lost. */
  private annotations(modifiers: SyntaxNode | null): {
    key?: string;
    ignored: boolean;
    nullable: boolean;
  } {
    let key: string | undefined;
    let ignored = false;
    let nullable = false;
    for (const annotation of this.annotationNodes(modifiers)) {
      const name = this.annotationName(annotation);
      const argument = this.annotationValue(annotation);
      if (name === 'JsonProperty' || name === 'SerializedName') {
        if (argument !== undefined && argument !== '') key = argument;
      } else if (name === 'JsonIgnore') {
        ignored = !/\bfalse\b/.test(this.source(annotation));
      } else if (NULLABLE.has(name)) {
        nullable = true;
      } else if (!SILENT.has(name)) {
        this.losses.add({ kind: 'annotation', name: `@${clipped(name)}` });
      }
    }
    return key === undefined ? { ignored, nullable } : { key, ignored, nullable };
  }

  /**
   * Lombok, JPA…: said lost. `@JsonNaming` in snake case gives the keys of the fields
   * that have no name of their own; any other strategy is said lost.
   */
  private classAnnotations(modifiers: SyntaxNode | null): boolean {
    let snakeCase = false;
    for (const annotation of this.annotationNodes(modifiers)) {
      const name = this.annotationName(annotation);
      if (name === 'JsonNaming' && /\bSnakeCaseStrategy\b/.test(this.source(annotation))) {
        snakeCase = true;
      } else if (!SILENT.has(name)) {
        this.losses.add({ kind: 'annotation', name: `@${clipped(name)}` });
      }
    }
    return snakeCase;
  }

  private annotationNodes(modifiers: SyntaxNode | null): SyntaxNode[] {
    if (modifiers === null) return [];
    return [...children(modifiers)].filter(
      (node) => node.name === 'Annotation' || node.name === 'MarkerAnnotation',
    );
  }

  /** `@javax.annotation.Nullable` is `Nullable`. */
  private annotationName(annotation: SyntaxNode): string {
    const name = annotation.getChild('Identifier') ?? annotation.getChild('ScopedIdentifier');
    if (name === null) return '';
    const text = this.source(name);
    return text.slice(text.lastIndexOf('.') + 1);
  }

  /** The string of `@X("a")` or `@X(value = "a")`. */
  private annotationValue(annotation: SyntaxNode): string | undefined {
    const list = annotation.getChild('AnnotationArgumentList');
    if (list === null) return undefined;
    let literal = list.getChild('StringLiteral');
    for (const pair of list.getChildren('ElementValuePair')) {
      const key = pair.getChild('Identifier');
      if (key !== null && this.source(key) === 'value') literal = pair.getChild('StringLiteral');
    }
    return literal === null ? undefined : stringValue(this.source(literal));
  }

  private typeNodeIn(node: SyntaxNode): SyntaxNode | undefined {
    for (const child of children(node)) if (TYPE_NODES.has(child.name)) return child;
    return undefined;
  }

  /** `java.util.List` is `List`; `Map<K, V>` is `Map`. */
  private simpleName(node: SyntaxNode): string {
    const text = this.writtenName(node);
    return clipped(text.slice(text.lastIndexOf('.') + 1));
  }

  /** The name of a type as written, without its arguments: `Order.Item`, `java.util.List`. */
  private writtenName(node: SyntaxNode): string {
    const base = node.name === 'GenericType' ? (node.firstChild ?? node) : node;
    return this.source(base).replace(/\s+/g, '');
  }

  /** The model name of a type: a class of the input first, or its simple name. */
  private typeName(node: SyntaxNode): string {
    return this.declaredName(this.writtenName(node)) ?? this.simpleName(node);
  }

  private javaType(node: SyntaxNode, depth: number, scope: ReadonlySet<string>): JavaType {
    if (depth > this.limits.maxDepth) throw new SourceReadError('too-deep');
    const plain = (expression: TypeExpr): JavaType => ({
      expression,
      primitive: false,
      optional: false,
    });
    switch (node.name) {
      case 'PrimitiveType': {
        const primitive = PRIMITIVES[this.source(node)];
        return primitive === undefined
          ? plain(ANY)
          : { expression: type(primitive), primitive: true, optional: false };
      }
      case 'ArrayType':
        return plain(this.arrayType(node, depth, scope));
      case 'Wildcard':
      case 'AnnotatedType': {
        const inner = this.typeNodeIn(node);
        return inner === undefined ? plain(ANY) : this.javaType(inner, depth + 1, scope);
      }
      default:
        return this.namedType(node, depth, scope);
    }
  }

  private arrayType(node: SyntaxNode, depth: number, scope: ReadonlySet<string>): TypeExpr {
    const element = this.typeNodeIn(node);
    const dimensions = node.getChildren('Dimension').length;
    if (element === undefined) return ANY;
    // `byte[]` is written as a Base64 string by Jackson and Gson.
    if (element.name === 'PrimitiveType' && this.source(element) === 'byte' && dimensions === 1) {
      return type({ kind: 'string' });
    }
    let expression = this.javaType(element, depth + 1, scope).expression;
    for (let index = 0; index < dimensions; index += 1) {
      expression = { kind: 'array', item: expression };
    }
    return expression;
  }

  /** The types given to a generic (`Page<User>`), in their order. */
  private typeArguments(node: SyntaxNode, depth: number, scope: ReadonlySet<string>): TypeExpr[] {
    const parts = node.getChild('TypeArguments');
    if (parts === null) return [];
    return [...children(parts)]
      .filter((child) => TYPE_NODES.has(child.name))
      .map((child) => {
        const inner = this.javaType(child, depth + 1, scope);
        // `Optional` inside a list: a value that may be `null`.
        return inner.optional ? nullable(inner.expression) : inner.expression;
      });
  }

  private namedType(node: SyntaxNode, depth: number, scope: ReadonlySet<string>): JavaType {
    const name = this.simpleName(node);
    const typeArguments = this.typeArguments(node, depth, scope);
    const argument = (index: number): TypeExpr => typeArguments[index] ?? ANY;
    const plain = (expression: TypeExpr): JavaType => ({
      expression,
      primitive: false,
      optional: false,
    });
    if (scope.has(name)) {
      this.losses.add({ kind: 'generic', name });
      return plain(type({ kind: 'unknown', reason: { kind: 'parameter', name } }));
    }
    // A class of the input is read before a class of the JDK of the same name.
    const declared = this.declaredName(this.writtenName(node));
    if (declared !== undefined) {
      return plain(
        typeArguments.length === 0
          ? { kind: 'named', name: declared }
          : { kind: 'named', name: declared, arguments: typeArguments },
      );
    }
    const known = KNOWN.get(name);
    if (known !== undefined) return plain(type(known));
    if (LISTS.has(name)) return plain({ kind: 'array', item: argument(0) });
    if (MAPS.has(name)) return plain({ kind: 'map', value: argument(1) });
    if (name === 'Optional') return { expression: argument(0), primitive: false, optional: true };
    const optionalPrimitive = OPTIONAL_PRIMITIVES[name];
    if (optionalPrimitive !== undefined) {
      return { expression: type(optionalPrimitive), primitive: false, optional: true };
    }
    return plain({ kind: 'named', name });
  }
}

/** `firstName` in Jackson's snake case: `first_name`. */
function snake(name: string): string {
  return words(name)
    .map((word) => word.toLowerCase())
    .join('_');
}

/** `getName`, `setName`, `isActive` of a field `name` or `active`. */
function isAccessor(method: string, fields: ReadonlySet<string>): boolean {
  const match = /^(?:get|set|is)([A-Z].*)$/.exec(method);
  const property = match?.[1];
  if (property === undefined) return false;
  return fields.has(property.charAt(0).toLowerCase() + property.slice(1));
}

/**
 * The grammar reads `>>` and `>>>` as shifts, and loses a type closed by five `>` or more
 * with the rest of its line. A run of `>` that closes generics is written `> > >` before
 * parsing; `spaces` holds where each space went, so that places can be given back. A `<`
 * counts as opening a generic until `;`, `{`, `}`, `(`, `)` or `=`: a shift of a field
 * value (`1 >> 2`) keeps its `>>`. Strings, characters and comments are left as they are.
 */
export function splitClosingAngles(text: string): { text: string; spaces: number[] } {
  if (!text.includes('>>')) return { text, spaces: [] };
  const parts: string[] = [];
  const spaces: number[] = [];
  let depth = 0;
  let index = 0;
  let copied = 0;
  while (index < text.length) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '/' && next === '/') {
      const end = text.indexOf('\n', index);
      index = end === -1 ? text.length : end;
    } else if (char === '/' && next === '*') {
      const end = text.indexOf('*/', index + 2);
      index = end === -1 ? text.length : end + 2;
    } else if (char === '"' || char === "'") {
      index = quotedEnd(text, index);
    } else {
      if (char === '<') {
        depth += 1;
      } else if (char === '>' && depth > 0) {
        depth -= 1;
        if (next === '>' && depth > 0) {
          parts.push(text.slice(copied, index + 1), ' ');
          copied = index + 1;
          spaces.push(copied + spaces.length);
        }
      } else if (char !== undefined && ';{}()='.includes(char)) {
        depth = 0;
      }
      index += 1;
    }
  }
  parts.push(text.slice(copied));
  return { text: parts.join(''), spaces };
}

/** Past a string, a text block or a character, escapes included. */
function quotedEnd(text: string, start: number): number {
  const quote = text[start] ?? '"';
  const closing = quote === '"' && text.startsWith('"""', start) ? '"""' : quote;
  let index = start + closing.length;
  while (index < text.length) {
    if (text[index] === '\\') index += 2;
    else if (text.startsWith(closing, index)) return index + closing.length;
    else if (text[index] === '\n' && closing.length === 1) return index;
    else index += 1;
  }
  return index;
}

/**
 * Type names given once each, cut at 64 characters: two names that only differ after
 * the cut are kept apart by a number.
 */
export class UniqueNames {
  private readonly taken = new Set<string>();
  /** The next number to try for each name: a name asked for again does not count up anew. */
  private readonly next = new Map<string, number>();

  give(wanted: string): string {
    const base = clipped(wanted);
    let name = base;
    let suffix = this.next.get(base) ?? 2;
    while (this.taken.has(name)) {
      const end = String(suffix);
      name = `${base.slice(0, MAX_IDENTIFIER - end.length)}${end}`;
      suffix += 1;
    }
    this.next.set(base, suffix);
    this.taken.add(name);
    return name;
  }

  has(name: string): boolean {
    return this.taken.has(name);
  }
}
